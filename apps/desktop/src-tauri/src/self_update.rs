use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub state: &'static str,
    pub current: String,
    pub version: Option<String>,
    pub notes: Option<String>,
    pub done: u64,
    pub total: Option<u64>,
    pub error: Option<String>,
    pub failed: Option<&'static str>,
    pub can_install: bool,
    pub reason: Option<String>,
    pub homepage: bool,
}

#[derive(Default)]
pub struct SelfUpdate {
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    view: View,
    update: Option<Update>,
    bytes: Option<Vec<u8>>,
    busy: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub enum Route {
    Updater,
    System,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Blocked {
    pub reason: String,
    pub homepage: bool,
}

fn manual(reason: &str) -> Blocked {
    Blocked { reason: reason.into(), homepage: true }
}

pub fn route() -> Result<Route, Blocked> {
    static ROUTE: OnceLock<Result<Route, Blocked>> = OnceLock::new();
    ROUTE.get_or_init(find_route).clone()
}

fn find_route() -> Result<Route, Blocked> {
    if cfg!(debug_assertions) {
        return Err(manual("This is a development build."));
    }
    #[cfg(target_os = "linux")]
    {
        let family = zl_install::host().linux_family.unwrap_or_default();
        let exe = std::env::var_os("APPIMAGE").map(std::path::PathBuf::from).or_else(|| std::env::current_exe().ok());
        let owner = exe.and_then(|p| zl_install::detect::pacman_owner(&p));
        return linux_route(tauri::utils::platform::bundle_type(), &family, owner.as_deref());
    }
    #[cfg(target_os = "macos")]
    {
        let exe = std::env::current_exe().unwrap_or_default();
        let bundle = exe.ancestors().nth(3).unwrap_or(exe.as_path());
        let read_only = bundle.parent().is_some_and(|dir| {
            let probe = dir.join(format!(".zlauncher-update-test-{}", std::process::id()));
            match std::fs::create_dir(&probe) {
                Ok(()) => std::fs::remove_dir(&probe).is_err(),
                Err(e) => e.raw_os_error() == Some(30),
            }
        });
        return macos_route(bundle, read_only);
    }
    #[allow(unreachable_code)]
    Ok(Route::Updater)
}

#[cfg(any(target_os = "macos", test))]
fn macos_route(bundle: &std::path::Path, read_only: bool) -> Result<Route, Blocked> {
    if read_only || bundle.components().any(|c| c.as_os_str() == "AppTranslocation") {
        return Err(Blocked {
            reason: "macOS runs this copy from a read-only place, so it can't replace itself. Quit ZLauncher, drag it into Applications in Finder and open it from there.".into(),
            homepage: false,
        });
    }
    Ok(Route::Updater)
}

#[cfg(target_os = "linux")]
fn linux_route(bundle: Option<tauri::utils::config::BundleType>, family: &str, owner: Option<&str>) -> Result<Route, Blocked> {
    use tauri::utils::config::BundleType;
    match (bundle, owner) {
        (_, Some(p)) if zl_install::detect::is_aur_package(p) => Err(Blocked {
            reason: format!("This copy is the pacman package {p}. Update it with your AUR helper, or with the new PKGBUILD from the homepage."),
            homepage: false,
        }),
        (Some(BundleType::AppImage), _) => Ok(Route::Updater),
        (Some(BundleType::Deb), _) if family == "debian" => Ok(Route::Updater),
        (Some(BundleType::Rpm), _) if family == "fedora" || family == "suse" => Ok(Route::Updater),
        (Some(BundleType::Deb), Some(_)) if family == "arch" => Ok(Route::System),
        (Some(BundleType::Deb) | Some(BundleType::Rpm), _) => Err(manual("This copy came from a package your system doesn't install directly.")),
        _ => Err(manual("This copy wasn't installed from one of the launcher's own packages.")),
    }
}

fn describe(v: &mut View) {
    let r = route();
    v.can_install = r.is_ok();
    (v.reason, v.homepage) = match r {
        Ok(_) => (None, false),
        Err(b) => (Some(b.reason), b.homepage),
    };
}

fn publish(app: &AppHandle, f: impl FnOnce(&mut Inner)) {
    let st = app.state::<SelfUpdate>();
    let view = {
        let mut g = st.inner.lock().unwrap();
        let before = g.view.state;
        f(&mut g);
        if g.view.state != before {
            tracing::info!(state = g.view.state, version = ?g.view.version, "launcher update");
        }
        g.view.clone()
    };
    let _ = app.emit("self-update", view);
}

pub fn view(app: &AppHandle) -> View {
    let st = app.state::<SelfUpdate>();
    let mut v = st.inner.lock().unwrap().view.clone();
    if v.state.is_empty() {
        v.state = "idle";
    }
    v.current = app.package_info().version.to_string();
    describe(&mut v);
    v
}

pub async fn check(app: AppHandle, download: bool) {
    {
        let st = app.state::<SelfUpdate>();
        let mut g = st.inner.lock().unwrap();
        if g.busy || g.bytes.is_some() {
            return;
        }
        g.busy = true;
    }
    let current = app.package_info().version.to_string();
    let ok = route();
    publish(&app, |g| {
        g.view = View { state: "checking", current: current.clone(), ..Default::default() };
        describe(&mut g.view);
    });
    let found = match app.updater() {
        Ok(u) => u.check().await.map_err(|e| e.to_string()),
        Err(e) => Err(e.to_string()),
    };
    match found {
        Ok(Some(u)) => {
            let (version, notes) = (u.version.clone(), u.body.clone());
            publish(&app, |g| {
                g.update = Some(u);
                g.view.state = "available";
                g.view.version = Some(version);
                g.view.notes = notes;
                g.busy = false;
            });
            if download && ok.is_ok() {
                let _ = fetch(&app).await;
            }
        }
        Ok(None) => publish(&app, |g| {
            g.view.state = "latest";
            g.busy = false;
        }),
        Err(e) => {
            tracing::info!(%e, "update check failed");
            publish(&app, |g| {
                g.view.state = "error";
                g.view.error = Some(e);
                g.busy = false;
            });
        }
    }
}

async fn fetch(app: &AppHandle) -> Result<(), String> {
    let update = {
        let st = app.state::<SelfUpdate>();
        let mut g = st.inner.lock().unwrap();
        if g.busy {
            return Err("Already downloading.".into());
        }
        g.busy = true;
        g.update.clone().ok_or("No update was found.")?
    };
    publish(app, |g| {
        g.view.state = "downloading";
        g.view.done = 0;
        g.view.total = None;
    });
    let a = app.clone();
    let mut done = 0u64;
    let mut last = std::time::Instant::now();
    let r = update
        .download(
            |chunk, total| {
                done += chunk as u64;
                if last.elapsed().as_millis() >= 200 {
                    last = std::time::Instant::now();
                    publish(&a, |g| {
                        g.view.done = done;
                        g.view.total = total;
                    });
                }
            },
            || {},
        )
        .await;
    match r {
        Ok(bytes) => {
            publish(app, |g| {
                g.bytes = Some(bytes);
                g.view.state = "ready";
                g.busy = false;
            });
            Ok(())
        }
        Err(e) => {
            let e = e.to_string();
            publish(app, |g| {
                g.view.state = "error";
                g.view.error = Some(e.clone());
                g.view.failed = Some("download");
                g.busy = false;
            });
            Err(e)
        }
    }
}

pub async fn install(app: AppHandle) -> Result<(), String> {
    let route = route().map_err(|b| b.reason)?;
    if matches!(app.state::<SelfUpdate>().inner.lock().unwrap().view.state, "waiting" | "installing") {
        return Err("ZLauncher is already updating.".into());
    }
    if app.state::<SelfUpdate>().inner.lock().unwrap().update.is_none() {
        check(app.clone(), false).await;
        let g = app.state::<SelfUpdate>();
        let g = g.inner.lock().unwrap();
        if g.update.is_none() {
            return Err(match (g.view.state, &g.view.error) {
                ("error", Some(e)) => e.clone(),
                _ => "No newer version of ZLauncher was found. Try again in a moment.".into(),
            });
        }
    }
    let have = app.state::<SelfUpdate>().inner.lock().unwrap().bytes.is_some();
    if !have {
        fetch(&app).await?;
    }
    let (update, bytes) = {
        let st = app.state::<SelfUpdate>();
        let mut g = st.inner.lock().unwrap();
        (g.update.clone().ok_or("No update was found.")?, g.bytes.take().ok_or("The update isn't downloaded.")?)
    };
    let shared = app.try_state::<crate::app::Shared>().map(|s| s.inner().clone());
    if let Some(s) = &shared {
        if s.others_busy(crate::app::SELF_ID) {
            publish(&app, |g| g.view.state = "waiting");
            s.wait_for_other_jobs(crate::app::SELF_ID).await;
        }
        s.flush_settings();
    }
    publish(&app, |g| g.view.state = "installing");
    let r = match (route, shared) {
        (Route::Updater, _) => tauri::async_runtime::spawn_blocking(move || update.install(bytes))
            .await
            .map_err(|e| e.to_string())
            .and_then(|r| r.map_err(|e| e.to_string())),
        (Route::System, Some(s)) => crate::app::install_self(&app, &s, &update.version, update.download_url.as_str(), bytes).await,
        (Route::System, None) => Err("The launcher isn't ready yet.".into()),
    };
    match r {
        Ok(()) => app.restart(),
        Err(e) => {
            publish(&app, |g| {
                g.view.state = "error";
                g.view.error = Some(e.clone());
                g.view.failed = Some("install");
            });
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(target_os = "linux")]
    #[test]
    fn each_linux_copy_updates_the_way_it_was_installed() {
        use tauri::utils::config::BundleType;
        assert_eq!(linux_route(Some(BundleType::AppImage), "arch", None), Ok(Route::Updater));
        assert_eq!(linux_route(Some(BundleType::Deb), "debian", Some("z-launcher")), Ok(Route::Updater));
        assert_eq!(linux_route(Some(BundleType::Rpm), "fedora", None), Ok(Route::Updater));
        assert_eq!(linux_route(Some(BundleType::Deb), "arch", Some("z-launcher")), Ok(Route::System));
        let aur = linux_route(Some(BundleType::Deb), "arch", Some("zlauncher-bin")).unwrap_err();
        assert!(!aur.homepage && aur.reason.contains("zlauncher-bin") && aur.reason.contains("AUR helper"), "{aur:?}");
        assert!(!linux_route(Some(BundleType::AppImage), "arch", Some("zlauncher-appimage")).unwrap_err().homepage);
        assert!(linux_route(Some(BundleType::Deb), "arch", None).unwrap_err().homepage);
        assert!(linux_route(Some(BundleType::Deb), "fedora", Some("z-launcher")).unwrap_err().homepage);
        assert!(linux_route(None, "arch", None).unwrap_err().homepage);
    }

    #[test]
    fn a_mac_copy_outside_applications_asks_to_be_moved() {
        use std::path::Path;
        assert_eq!(macos_route(Path::new("/Applications/ZLauncher.app"), false), Ok(Route::Updater));
        assert_eq!(macos_route(Path::new("/Users/z/Applications/ZLauncher.app"), false), Ok(Route::Updater));
        let moved = macos_route(Path::new("/private/var/folders/pq/x/T/AppTranslocation/C5AE9FD5/d/ZLauncher.app"), false).unwrap_err();
        assert!(!moved.homepage && moved.reason.contains("drag it into Applications"), "{moved:?}");
        assert!(macos_route(Path::new("/Volumes/ZLauncher/ZLauncher.app"), true).is_err());
    }
}
