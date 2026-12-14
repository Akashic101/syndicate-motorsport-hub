/**
 * Mod download links come from server configs and point anywhere. Only links to a page
 * about the mod (Overtake, RaceDepartment, the creator's own site or store) are shown;
 * bare file-host links (Mega, Google Drive, MediaFire…) are hidden: they can break or be
 * swapped for another file without anyone noticing, and there's nothing to read first.
 */

/** File hosts, matched on the domain and all of its subdomains. */
const FILE_HOSTS = [
	'mega.nz',
	'mega.io',
	'mega.co.nz',
	'drive.google.com',
	'drive.usercontent.google.com',
	'docs.google.com',
	'mediafire.com',
	'modsfire.com',
	'sharemods.com',
	'udrop.com',
	'onedrive.live.com',
	'1drv.ms',
	'sharepoint.com',
	'dropbox.com',
	'dropboxusercontent.com',
	'wetransfer.com',
	'we.tl',
	'zalohuj.eu',
	'files.assettocorsaclub.com',
	'pixeldrain.com',
	'gofile.io',
	'workupload.com',
	'uploadhaven.com',
	'filedropper.com',
	'box.com',
	'icloud.com',
	'yadi.sk',
	'disk.yandex.ru',
	'disk.yandex.com'
];

/** The link when it's worth showing, otherwise null. */
export function modPageUrl(url: string | null | undefined): string | null {
	if (!url) return null;
	let parsed: URL;
	try {
		parsed = new URL(url.trim());
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
	const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
	if (FILE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return null;
	return parsed.href;
}
