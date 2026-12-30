//! Hands the browser a newer version of the app to download.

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
        Ok(false) => Err("There is no browser here to download it with".into()),
        Err(e) => Err(format!("Could not open the browser: {e}")),
    }
}

#[cfg(test)]
mod tests {
    use super::is_release;

    #[test]
    fn only_opens_this_apps_releases() {
        assert!(is_release("https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/v0.4.0/Essentials-Studio-Mobile-v0.4.0.apk"));
        for bad in ["https://example.com/a.apk", "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/../../../../x/y/a.apk",
            "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/v1/a.zip", "intent://x#Intent;end"] {
            assert!(!is_release(bad), "{bad}");
        }
    }
}
