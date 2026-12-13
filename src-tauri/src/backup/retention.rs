//! Which backups to delete: anything older than the keep window, except the newest.

use super::s3::Backup;

pub const KEEP_MS: i64 = 7 * 24 * 60 * 60 * 1000;

/// The keys of backups older than `KEEP_MS`. The newest backup is always kept,
/// so a library left unchanged for weeks still has one.
pub fn expired(backups: &[Backup], now_ms: i64) -> Vec<String> {
    let mut newest_first: Vec<&Backup> = backups.iter().collect();
    newest_first.sort_by_key(|b| std::cmp::Reverse(b.saved_at));
    newest_first
        .into_iter()
        .skip(1)
        .filter(|b| now_ms - b.saved_at > KEEP_MS)
        .map(|b| b.key.clone())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 24 * 60 * 60 * 1000;

    fn backup(key: &str, days_ago: i64) -> Backup {
        Backup { key: key.into(), saved_at: 100 * DAY - days_ago * DAY, size: 1 }
    }

    #[test]
    fn deletes_backups_older_than_a_week() {
        let backups = [backup("new", 0), backup("six", 6), backup("eight", 8), backup("thirty", 30)];
        assert_eq!(expired(&backups, 100 * DAY), ["eight", "thirty"]);
    }

    #[test]
    fn always_keeps_the_newest() {
        let backups = [backup("old", 40), backup("older", 50)];
        assert_eq!(expired(&backups, 100 * DAY), ["older"]);
        assert!(expired(&[backup("only", 90)], 100 * DAY).is_empty());
    }
}
