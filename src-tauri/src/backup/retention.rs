//! Which backups to delete: everything but the newest few.

use super::s3::Backup;

/// How many backups to keep. A count rather than an age, so frequent edits can't pile up copies.
pub const KEEP: usize = 20;

/// The keys of every backup older than the newest `KEEP`.
pub fn expired(backups: &[Backup]) -> Vec<String> {
    let mut newest_first: Vec<&Backup> = backups.iter().collect();
    newest_first.sort_by_key(|b| std::cmp::Reverse(b.saved_at));
    newest_first.into_iter().skip(KEEP).map(|b| b.key.clone()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn backup(n: i64) -> Backup {
        Backup { key: format!("b{n}"), saved_at: n, size: 1 }
    }

    #[test]
    fn keeps_the_newest_and_deletes_the_rest() {
        let backups: Vec<Backup> = (1..=KEEP as i64 + 3).map(backup).collect();
        assert_eq!(expired(&backups), ["b3", "b2", "b1"]);
    }

    #[test]
    fn deletes_nothing_until_there_are_more_than_enough() {
        let backups: Vec<Backup> = (1..=KEEP as i64).map(backup).collect();
        assert!(expired(&backups).is_empty());
    }
}
