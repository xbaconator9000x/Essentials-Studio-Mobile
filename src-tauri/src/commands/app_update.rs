//! Hands the browser this app's own pages on GitHub: a newer version to download, or a form to report a problem.

const RELEASES: &str = "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/";

/// Only this app's own releases, and nothing that could mean somewhere else.
fn is_release(url: &str) -> bool {
    url.strip_prefix(RELEASES).is_some_and(|rest| {
        rest.ends_with(".apk") && !rest.contains("..") && rest.chars().all(|c| c.is_ascii_alphanumeric() || "/._-".contains(c))
    })
}

#[tauri::command]
pub async fn open_update_download(url: String) -> Result<(), String> {
    if !is_release(&url) { return Err("That is not a release of this app".into()); }
    #[cfg(target_os = "android")]
    return open_in_browser(&url);
    #[cfg(not(target_os = "android"))]
    Err("Updates are only downloaded this way on Android".into())
}

/// The form for a new issue, with some of it filled in.
fn is_report(url: &str) -> bool {
    url.strip_prefix("https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues/new?").is_some_and(|rest| {
        rest.len() < 2000 && rest.chars().all(|c| c.is_ascii_alphanumeric() || "=&%+._-*".contains(c))
    })
}

/// The guide as a PDF, for someone who would rather read it somewhere else.
const GUIDE: &str = "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/raw/main/docs/Essentials-Studio-Mobile-Guide.pdf";

#[tauri::command]
pub async fn open_report_form(url: String) -> Result<(), String> {
    if !is_report(&url) && url != GUIDE { return Err("That is not this app's report form".into()); }
    #[cfg(target_os = "android")]
    return open_in_browser(&url);
    #[cfg(not(target_os = "android"))]
    Err("Go to the app's page on GitHub to report this".into())
}

#[cfg(target_os = "android")]
fn open_in_browser(url: &str) -> Result<(), String> {
    use jni::objects::{JObject, JValue};
    let open = || -> Result<bool, jni::errors::Error> {
        let context = ndk_context::android_context();
        let vm = unsafe { jni::JavaVM::from_raw(context.vm().cast()) }?;
        let mut env = vm.attach_current_thread()?;
        let activity = unsafe { JObject::from_raw(context.context().cast()) };
        let text = JObject::from(env.new_string(url)?);
        let uri = env.call_static_method("android/net/Uri", "parse", "(Ljava/lang/String;)Landroid/net/Uri;", &[JValue::Object(&text)])?.l()?;
        let action = JObject::from(env.new_string("android.intent.action.VIEW")?);
        let intent = env.new_object("android/content/Intent", "(Ljava/lang/String;Landroid/net/Uri;)V", &[JValue::Object(&action), JValue::Object(&uri)])?;
        const NEW_TASK: i32 = 0x1000_0000;
        env.call_method(&intent, "addFlags", "(I)Landroid/content/Intent;", &[JValue::Int(NEW_TASK)])?;
        let started = env.call_method(&activity, "startActivity", "(Landroid/content/Intent;)V", &[JValue::Object(&intent)]);
        if env.exception_check()? {
            env.exception_clear()?;
            return Ok(false);
        }
        started.map(|_| true)
    };
    match open() {
        Ok(true) => Ok(()),
        Ok(false) => Err("There is no browser here to open it with".into()),
        Err(e) => Err(format!("Could not open the browser: {e}")),
    }
}

#[cfg(test)]
mod tests {
    use super::{is_release, is_report};

    #[test]
    fn only_opens_this_apps_report_form() {
        assert!(is_report("https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues/new?template=bug.yml&version=0.5.0&device=Android+16+%28Pixel+8%29"));
        for bad in ["https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues/new?a=b#c", "https://example.com/issues/new?a=b", "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues/news"] {
            assert!(!is_report(bad), "{bad}");
        }
    }

    #[test]
    fn only_opens_this_apps_releases() {
        assert!(is_release("https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/v0.4.0/Essentials-Studio-Mobile-v0.4.0.apk"));
        for bad in ["https://example.com/a.apk", "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/../../../../x/y/a.apk",
            "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/v1/a.zip", "intent://x#Intent;end"] {
            assert!(!is_release(bad), "{bad}");
        }
    }
}
