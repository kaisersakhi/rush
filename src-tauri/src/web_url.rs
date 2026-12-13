use url::Url;

use crate::error::{Error, Result};

/// Turns what a person typed ("app.example.com", "localhost:3000") into an http(s) URL.
pub fn normalize(input: &str) -> Result<Url> {
    let input = input.trim();
    if input.is_empty() {
        return Err(Error::InvalidUrl("Enter an address"));
    }
    if input.contains("://") {
        return parse(input);
    }
    let scheme = if is_local(input) { "http" } else { "https" };
    parse(&format!("{scheme}://{input}"))
}

/// Parses an address that must already be a complete http(s) URL.
pub fn parse(input: &str) -> Result<Url> {
    let url =
        Url::parse(input).map_err(|_| Error::InvalidUrl("That doesn't look like a web address"))?;
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
        return Err(Error::InvalidUrl("Use an http or https address"));
    }
    Ok(url)
}

fn is_local(input: &str) -> bool {
    ["localhost", "127.", "0.0.0.0"]
        .iter()
        .any(|prefix| input.starts_with(prefix))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_https_to_bare_hosts() {
        assert_eq!(
            normalize("example.com").unwrap().as_str(),
            "https://example.com/"
        );
    }

    #[test]
    fn uses_http_for_local_addresses() {
        assert_eq!(
            normalize("localhost:3000/admin").unwrap().as_str(),
            "http://localhost:3000/admin"
        );
        assert_eq!(
            normalize("127.0.0.1:8080").unwrap().as_str(),
            "http://127.0.0.1:8080/"
        );
    }

    #[test]
    fn rejects_other_schemes_and_blanks() {
        assert!(normalize("ftp://example.com").is_err());
        assert!(normalize("   ").is_err());
        assert!(parse("example.com").is_err());
    }
}
