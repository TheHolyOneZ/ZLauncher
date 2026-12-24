use std::ffi::{c_char, c_int, c_void, CStr};
use std::sync::OnceLock;

use webkit2gtk::glib::gobject_ffi::{g_type_class_ref, GObject, GObjectClass};
use webkit2gtk::glib::prelude::StaticType;
use webkit2gtk::glib::translate::IntoGlib;

type Ptr = *mut c_void;
type Constructed = unsafe extern "C" fn(*mut GObject);

const DAMAGE_TRACKING: [&CStr; 2] = [
    c"PropagateDamagingInformation",
    c"UseDamagingInformationForCompositing",
];

static ORIGINAL: OnceLock<Option<Constructed>> = OnceLock::new();

pub fn paint_whole_frames() {
    unsafe {
        let class = g_type_class_ref(webkit2gtk::Settings::static_type().into_glib())
            .cast::<GObjectClass>();
        if !class.is_null() && ORIGINAL.set((*class).constructed).is_ok() {
            (*class).constructed = Some(constructed);
        }
    }
}

unsafe extern "C" fn constructed(settings: *mut GObject) {
    if let Some(Some(original)) = ORIGINAL.get() {
        original(settings);
    }
    let set: Option<unsafe extern "C" fn(Ptr, Ptr, c_int)> =
        symbol(c"webkit_settings_set_feature_enabled");
    if let Some(set) = set {
        each_feature(|feature, name| {
            if DAMAGE_TRACKING.contains(&name) {
                unsafe { set(settings.cast(), feature, 0) };
            }
        });
    }
}

fn symbol<T: Copy>(name: &CStr) -> Option<T> {
    assert_eq!(size_of::<T>(), size_of::<Ptr>());
    let found = unsafe { libc::dlsym(libc::RTLD_DEFAULT, name.as_ptr()) };
    (!found.is_null()).then(|| unsafe { std::mem::transmute_copy(&found) })
}

fn each_feature(mut visit: impl FnMut(Ptr, &CStr)) -> Option<()> {
    let all: unsafe extern "C" fn() -> Ptr = symbol(c"webkit_settings_get_all_features")?;
    let length: unsafe extern "C" fn(Ptr) -> usize = symbol(c"webkit_feature_list_get_length")?;
    let get: unsafe extern "C" fn(Ptr, usize) -> Ptr = symbol(c"webkit_feature_list_get")?;
    let unref: unsafe extern "C" fn(Ptr) = symbol(c"webkit_feature_list_unref")?;
    let identifier: unsafe extern "C" fn(Ptr) -> *const c_char =
        symbol(c"webkit_feature_get_identifier")?;
    unsafe {
        let list = all();
        for i in 0..length(list) {
            let feature = get(list, i);
            visit(feature, CStr::from_ptr(identifier(feature)));
        }
        unref(list);
    }
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn damage_tracking_is_known_as_a_pair_or_not_at_all() {
        let mut total = 0;
        let mut known = 0;
        let listed = each_feature(|_, name| {
            total += 1;
            known += usize::from(DAMAGE_TRACKING.contains(&name));
        });
        assert!(listed.is_none() || total > 0);
        assert!(known == 0 || known == DAMAGE_TRACKING.len());
    }
}
