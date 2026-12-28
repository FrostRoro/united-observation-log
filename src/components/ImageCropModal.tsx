import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Cropper, { type Area } from 'react-easy-crop'
import 'react-easy-crop/react-easy-crop.css'
import { Icon } from './Icon'

export function ImageCropModal({
  imageUrl,
  aspect = 16 / 9,
  busy = false,
  title = '裁剪活动封面',
  eyebrow = 'CROP COVER',
  onCancel,
  onConfirm,
}: {
  imageUrl: string
  aspect?: number
  busy?: boolean
  title?: string
  eyebrow?: string
  onCancel: () => void
  onConfirm: (area: Area) => void
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  const body = (
    <div className="image-crop-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="image-crop-dialog">
        <div className="image-crop-head">
          <div>
            <p className="page-eyebrow">{eyebrow}</p>
            <h2>{title}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onCancel}
            disabled={busy}
            aria-label="关闭裁剪"
          >
            <Icon name="close" size={17} />
          </button>
        </div>

        <div className="image-crop-stage">
          <Cropper
            image={imageUrl}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, croppedAreaPixels) => setArea(croppedAreaPixels)}
            showGrid
          />
        </div>

        <div className="image-crop-controls">
          <span>拖动调整位置</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            aria-label="缩放图片"
          />
          <span>缩放</span>
        </div>

        <div className="image-crop-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => area && onConfirm(area)}
            disabled={!area || busy}
          >
            {busy ? '正在处理…' : '裁剪并上传'}
          </button>
        </div>
      </div>
    </div>
  )

  return createPortal(body, document.body)
}
