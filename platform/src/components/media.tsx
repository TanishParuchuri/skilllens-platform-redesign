/** Renders question assets served by the access-checked /api/media route. */
export type Asset = { assetId: string; role: string; alt?: string }

export function AssetView({ asset }: { asset: Asset }) {
  const src = `/api/media/${asset.assetId}`
  if (asset.role === 'audio') return <audio controls preload="metadata" src={src} className="w-full" aria-label={asset.alt || 'Audio recording'} />
  if (asset.role === 'pdf') return <a href={src} target="_blank" rel="noreferrer" className="font-medium text-blue hover:underline">Open attached PDF{asset.alt ? `: ${asset.alt}` : ''}</a>
  // eslint-disable-next-line @next/next/no-img-element -- private, access-checked files: not for the public image optimiser
  return <img src={src} alt={asset.alt || 'Question figure'} className="max-h-[420px] max-w-full rounded-xl border border-line bg-white object-contain" />
}

export function AssetList({ assets }: { assets: Asset[] | undefined }) {
  if (!assets?.length) return null
  return <div className="my-4 flex flex-wrap gap-4">{assets.map(a => <AssetView key={a.assetId} asset={a} />)}</div>
}
