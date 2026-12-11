# Checking a download against its published checksum

Every release carries `SHA256SUMS-Windows.txt`, `SHA256SUMS-macOS.txt` and `SHA256SUMS-Linux.txt`, one line per
file: the sha256, two spaces, the file name. Each list is written on the machine that built the files, right
before they are uploaded.

## Check a download you already have

Put the file and its list in one folder, then run one command:

```bash
sha256sum -c SHA256SUMS-Windows.txt      # macOS: shasum -a 256 -c SHA256SUMS-macOS.txt
```

`OK` on every line means the file is the one CI built. `FAILED` means the bytes changed after the upload: delete
the file, do not run it, and download it again from the release page.

## Check a whole release, the same way CI does

```bash
bun scripts/release-sums.ts <folder with the downloaded files> --verify SHA256SUMS-Windows.txt
```

It prints `missing:` for a file the list names and the folder does not hold, `changed:` for a wrong sum, and
`N file(s) match` when every line is good. It exits 1 on the first problem, so a script can use it.

The list covers the installer and the files that travel with it (`.blockmap`, the update `latest.yml` or
`latest-mac.yml`, and the `.json` feed), because an update is only as good as the file it points at.
