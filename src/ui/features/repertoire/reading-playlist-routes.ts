export function readingPlaylistsPath(orgSlug: string): string {
  return `/${orgSlug}/setlist`;
}

export function readingPlaylistNewPath(orgSlug: string): string {
  return `/${orgSlug}/setlist/novo`;
}

export function readingPlaylistEditPath(orgSlug: string, playlistId: string): string {
  return `/${orgSlug}/setlist/${playlistId}`;
}

export function readingPlaylistReaderPath(
  orgSlug: string,
  playlistId: string,
  itemIndex: number,
): string {
  return `/${orgSlug}/setlist/${playlistId}/${itemIndex}`;
}
