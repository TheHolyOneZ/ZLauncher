use std::path::Path;

use crate::Result;

pub(crate) fn attach(hdiutil: &mut dyn FnMut(&[&str]) -> Result<String>, image: &Path, mount: &str, work: &Path) -> Result<()> {
    let image = image.to_string_lossy();
    let first = match hdiutil(&["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount, &image]) {
        Ok(_) => return Ok(()),
        Err(e) => e,
    };
    let copy = work.join("image.cdr");
    let copy = copy.to_string_lossy();
    hdiutil(&["convert", "-quiet", "-format", "UDTO", "-o", &copy, &image]).map_err(|_| first)?;
    hdiutil(&["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount, &copy]).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Error;

    fn run(fails: fn(&str) -> bool) -> (Result<()>, Vec<String>) {
        let mut calls = Vec::new();
        let r = attach(
            &mut |a| {
                let line = a.join(" ");
                calls.push(line.clone());
                if fails(&line) {
                    Err(Error::new(format!("hdiutil failed: hdiutil: {} canceled", a[0])))
                } else {
                    Ok(String::new())
                }
            },
            Path::new("/tmp/Tool.dmg"),
            "/tmp/mnt",
            Path::new("/tmp/work"),
        );
        (r, calls)
    }

    #[test]
    fn a_plain_image_is_attached_once() {
        let (r, calls) = run(|_| false);
        assert!(r.is_ok());
        assert_eq!(calls, ["attach -nobrowse -readonly -noautoopen -mountpoint /tmp/mnt /tmp/Tool.dmg"]);
    }

    #[test]
    fn an_image_with_a_license_is_attached_as_a_plain_copy() {
        let (r, calls) = run(|l| l.starts_with("attach") && l.ends_with(".dmg"));
        assert!(r.is_ok());
        assert_eq!(
            calls,
            [
                "attach -nobrowse -readonly -noautoopen -mountpoint /tmp/mnt /tmp/Tool.dmg",
                "convert -quiet -format UDTO -o /tmp/work/image.cdr /tmp/Tool.dmg",
                "attach -nobrowse -readonly -noautoopen -mountpoint /tmp/mnt /tmp/work/image.cdr",
            ]
        );
    }

    #[test]
    fn a_broken_image_reports_the_first_error() {
        let (r, calls) = run(|_| true);
        assert_eq!(r.err().map(|e| e.message).as_deref(), Some("hdiutil failed: hdiutil: attach canceled"));
        assert_eq!(calls.len(), 2);
    }
}
