use reqwest::{Client, header::CONTENT_TYPE};
use scraper::{Html, Selector};
use url::Url;

use super::{icon::IconCandidate, read_limited};

const MAX_PAGE_BYTES: usize = 4 * 1024 * 1024;

pub struct Page {
    /// Where redirects ended up.
    pub final_url: Url,
    pub status: u16,
    /// Present when the response was HTML.
    pub info: Option<PageInfo>,
}

#[derive(Default)]
pub struct PageInfo {
    pub title: Option<String>,
    pub site_name: Option<String>,
    pub description: Option<String>,
    pub theme_color: Option<String>,
    pub icons: Vec<IconCandidate>,
    pub manifest: Option<Url>,
}

/// Fetches a page. Returns `None` only when the site could not be reached at all.
pub async fn fetch(client: &Client, url: &Url) -> Option<Page> {
    let response = client.get(url.clone()).send().await.ok()?;
    let final_url = response.url().clone();
    let status = response.status().as_u16();
    let is_html = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.contains("html"));

    let info = if is_html {
        read_limited(response, MAX_PAGE_BYTES)
            .await
            .map(|body| parse(&String::from_utf8_lossy(&body), &final_url))
    } else {
        None
    };
    Some(Page {
        final_url,
        status,
        info,
    })
}

pub fn parse(html: &str, base: &Url) -> PageInfo {
    let doc = Html::parse_document(html);
    let meta = |selector: &str| attr(&doc, selector, "content");

    PageInfo {
        title: title(&doc).or_else(|| meta(r#"meta[property="og:title"]"#)),
        site_name: meta(r#"meta[property="og:site_name"]"#)
            .or_else(|| meta(r#"meta[name="application-name"]"#))
            .or_else(|| meta(r#"meta[name="apple-mobile-web-app-title"]"#)),
        description: meta(r#"meta[name="description"]"#)
            .or_else(|| meta(r#"meta[property="og:description"]"#)),
        theme_color: meta(r#"meta[name="theme-color"]"#),
        icons: icon_links(&doc, base),
        manifest: attr(&doc, r#"link[rel="manifest"]"#, "href")
            .and_then(|href| base.join(&href).ok()),
    }
}

fn select<'a>(doc: &'a Html, selector: &str) -> impl Iterator<Item = scraper::ElementRef<'a>> {
    let selector = Selector::parse(selector).expect("selectors in this module are valid");
    doc.select(&selector).collect::<Vec<_>>().into_iter()
}

/// The first non-empty value of `name` on elements matching `selector`.
fn attr(doc: &Html, selector: &str, name: &str) -> Option<String> {
    select(doc, selector)
        .filter_map(|el| el.value().attr(name))
        .map(str::trim)
        .find(|v| !v.is_empty())
        .map(str::to_string)
}

fn title(doc: &Html) -> Option<String> {
    let text: String = select(doc, "title").next()?.text().collect();
    let collapsed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!collapsed.is_empty()).then_some(collapsed)
}

fn icon_links(doc: &Html, base: &Url) -> Vec<IconCandidate> {
    select(doc, "link[rel][href]")
        .filter_map(|el| {
            let el = el.value();
            let rel = el.attr("rel")?;
            if !rel.to_ascii_lowercase().contains("icon") {
                return None;
            }
            let url = base.join(el.attr("href")?).ok()?;
            IconCandidate::from_link(url, rel, el.attr("sizes"))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const HTML: &str = r##"<html><head>
        <title>
          Dashboard | Acme
        </title>
        <meta property="og:site_name" content="Acme">
        <meta name="description" content="Ops console">
        <meta name="theme-color" content="#123456">
        <link rel="icon" href="/favicon-32.png" sizes="32x32">
        <link rel="apple-touch-icon" href="/touch.png">
        <link rel="mask-icon" href="/mask.svg">
        <link rel="manifest" href="/site.webmanifest">
    </head></html>"##;

    #[test]
    fn reads_names_and_links() {
        let base = Url::parse("https://acme.io/app/").unwrap();
        let info = parse(HTML, &base);
        assert_eq!(info.title.as_deref(), Some("Dashboard | Acme"));
        assert_eq!(info.site_name.as_deref(), Some("Acme"));
        assert_eq!(info.description.as_deref(), Some("Ops console"));
        assert_eq!(info.theme_color.as_deref(), Some("#123456"));
        assert_eq!(
            info.manifest.unwrap().as_str(),
            "https://acme.io/site.webmanifest"
        );
        // the monochrome mask icon is skipped
        let urls: Vec<_> = info.icons.iter().map(|i| i.url.path()).collect();
        assert_eq!(urls, ["/favicon-32.png", "/touch.png"]);
    }
}
