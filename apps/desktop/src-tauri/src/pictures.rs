use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{bail, ensure, Context};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use reqwest::Url;
use sha2::{Digest, Sha256};
use tauri::http::{Response, StatusCode};
use tokio::sync::Semaphore;

use crate::app::Shared;

pub const SCHEME: &str = "picture";

const WIDTHS: [u32; 2] = [640, 1280];
const HOSTS: [&str; 2] = ["zsync.eu", "zlogic.eu"];
const MAX_BYTES: usize = 20 * 1024 * 1024;
const MAX_SIDE: u32 = 10_000;
const FRESH: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const QUALITY: u8 = 86;

static TURNS: Semaphore = Semaphore::const_new(4);

pub async fn serve(state: Option<Shared>, path: String) -> Response<Vec<u8>> {
    let made = match state.zip(wanted(&path)) {
        Some((state, (width, url))) => load(&state, width, url).await,
        None => Err(anyhow::anyhow!("not a picture of ours: {path}")),
    };
    let mut answer = Response::new(Vec::new());
    match made {
        Ok(bytes) => {
            let kind = if bytes.starts_with(b"\x89PNG") {
                "image/png"
            } else {
                "image/jpeg"
            };
            answer
                .headers_mut()
                .insert("content-type", kind.parse().expect("a plain header"));
            *answer.body_mut() = bytes;
        }
        Err(e) => {
            tracing::info!("picture left at full size: {e:#}");
            *answer.status_mut() = StatusCode::NOT_FOUND;
        }
    }
    answer
}

fn wanted(path: &str) -> Option<(u32, Url)> {
    let path = percent_encoding::percent_decode_str(path.trim_start_matches('/'))
        .decode_utf8()
        .ok()?;
    let (width, url) = path.split_once('/')?;
    let width = width.parse().ok().filter(|w| WIDTHS.contains(w))?;
    let url = Url::parse(url).ok()?;
    ours(&url).then_some((width, url))
}

fn ours(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.host_str().is_some_and(|h| HOSTS.contains(&h))
}

fn place(folder: &Path, width: u32, url: &Url) -> PathBuf {
    let digest = Sha256::digest(url.as_str().as_bytes());
    let name: String = digest[..16].iter().map(|b| format!("{b:02x}")).collect();
    folder.join(format!("{name}-{width}"))
}

async fn load(state: &Shared, width: u32, url: Url) -> anyhow::Result<Vec<u8>> {
    let file = place(&state.pictures, width, &url);
    if let Ok(bytes) = tokio::fs::read(&file).await {
        if !fresh(&file).await {
            let (state, file) = (state.clone(), file.clone());
            tauri::async_runtime::spawn(async move {
                if let Err(e) = make(&state, width, url, &file).await {
                    tracing::debug!("picture not refreshed: {e:#}");
                }
            });
        }
        return Ok(bytes);
    }
    make(state, width, url, &file).await
}

async fn fresh(file: &Path) -> bool {
    let changed = tokio::fs::metadata(file).await.and_then(|m| m.modified());
    changed.is_ok_and(|t| t.elapsed().map_or(true, |age| age < FRESH))
}

async fn make(state: &Shared, width: u32, url: Url, file: &Path) -> anyhow::Result<Vec<u8>> {
    let _turn = TURNS.acquire().await?;
    let mut answer = state
        .client
        .get(url)
        .timeout(Duration::from_secs(30))
        .send()
        .await?
        .error_for_status()?;
    ensure!(ours(answer.url()), "redirected to {}", answer.url());
    let mut original = Vec::new();
    while let Some(chunk) = answer.chunk().await? {
        original.extend_from_slice(&chunk);
        if original.len() > MAX_BYTES {
            bail!("the picture is too large");
        }
    }
    let small = tauri::async_runtime::spawn_blocking(move || shrink(&original, width)).await??;
    if let Err(e) = keep(file, &small).await {
        tracing::debug!("picture not saved: {e:#}");
    }
    Ok(small)
}

async fn keep(file: &Path, bytes: &[u8]) -> anyhow::Result<()> {
    let folder = file.parent().context("no folder for pictures")?;
    tokio::fs::create_dir_all(folder).await?;
    let part = file.with_extension("part");
    tokio::fs::write(&part, bytes).await?;
    tokio::fs::rename(&part, file).await?;
    Ok(())
}

fn shrink(original: &[u8], width: u32) -> anyhow::Result<Vec<u8>> {
    let mut reader = image::ImageReader::new(Cursor::new(original)).with_guessed_format()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    reader.limits(limits);
    let mut picture = reader.decode()?;
    if picture.width() > width {
        picture = picture.resize(width, u32::MAX, FilterType::CatmullRom);
    }
    let mut out = Cursor::new(Vec::new());
    if picture.color().has_alpha() {
        picture.write_to(&mut out, image::ImageFormat::Png)?;
    } else {
        picture
            .to_rgb8()
            .write_with_encoder(JpegEncoder::new_with_quality(&mut out, QUALITY))?;
    }
    Ok(out.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn encoded(url: &str, width: u32) -> String {
        let plain = format!("{width}/{url}");
        let name =
            percent_encoding::utf8_percent_encode(&plain, percent_encoding::NON_ALPHANUMERIC);
        format!("/{name}")
    }

    #[test]
    fn only_pictures_from_our_own_sites_are_fetched() {
        let good = encoded("https://zsync.eu/motion-graphics/zhell.jpg", 640);
        assert_eq!(wanted(&good).unwrap().0, 640);
        assert!(wanted(&encoded("https://zlogic.eu/a b.png", 1280)).is_some());
        for bad in [
            "http://zsync.eu/a.jpg",
            "https://zsync.eu.example.com/a.jpg",
            "https://zsync.eu@example.com/a.jpg",
            "https://zsync.eu:8443/a.jpg",
            "https://127.0.0.1/a.jpg",
            "file:///etc/passwd",
            "",
        ] {
            assert!(wanted(&encoded(bad, 640)).is_none(), "{bad}");
        }
        assert!(wanted(&encoded("https://zsync.eu/a.jpg", 9999)).is_none());
        assert!(wanted("/nothing").is_none());
    }

    #[test]
    fn large_pictures_get_small_and_small_ones_keep_their_size() {
        let jpeg = |w, h| {
            let mut out = Cursor::new(Vec::new());
            image::RgbImage::from_pixel(w, h, image::Rgb([20, 90, 200]))
                .write_to(&mut out, image::ImageFormat::Jpeg)
                .unwrap();
            out.into_inner()
        };
        let size = |bytes: &[u8]| {
            let p = image::load_from_memory(bytes).unwrap();
            (p.width(), p.height())
        };
        assert_eq!(size(&shrink(&jpeg(1920, 1080), 640).unwrap()), (640, 360));
        assert_eq!(size(&shrink(&jpeg(300, 200), 640).unwrap()), (300, 200));
        assert!(shrink(b"<html>not a picture</html>", 640).is_err());
    }

    #[test]
    fn see_through_pictures_stay_see_through() {
        let mut png = Cursor::new(Vec::new());
        image::RgbaImage::from_pixel(1300, 10, image::Rgba([9, 9, 9, 0]))
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let small = shrink(&png.into_inner(), 1280).unwrap();
        assert!(small.starts_with(b"\x89PNG"));
        assert!(image::load_from_memory(&small).unwrap().color().has_alpha());
    }

    #[test]
    fn each_size_of_a_picture_has_its_own_file() {
        let url = Url::parse("https://zsync.eu/a.jpg").unwrap();
        let folder = Path::new("pictures");
        assert_ne!(place(folder, 640, &url), place(folder, 1280, &url));
        assert_eq!(place(folder, 640, &url), place(folder, 640, &url));
    }
}
