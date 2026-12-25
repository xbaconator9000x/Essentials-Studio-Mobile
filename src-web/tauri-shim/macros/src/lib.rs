use proc_macro::TokenStream;

/// Stands in for `#[tauri::command]` and leaves the function as it is.
#[proc_macro_attribute]
pub fn command(_: TokenStream, item: TokenStream) -> TokenStream {
    item
}
