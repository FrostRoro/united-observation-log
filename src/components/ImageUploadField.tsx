import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { Area } from 'react-easy-crop'
import { Icon } from './Icon'
import { ImageCropModal } from './ImageCropModal'
import { ApiError, apiUploadImage } from '../lib/api'
import {
  ImageCompressionError,
  MAX_INPUT_IMAGE_BYTES,
  MAX_OUTPUT_IMAGE_BYTES,
  compressImage,
  ensureStaticImage,
} from '../lib/compressImage'
import { cropImageToFile } from '../lib/cropImage'

function uploadError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'file_too_large':
        return '单张图片不能超过 2MB。'
      case 'unsupported_image_type':
        return '只支持 JPG、PNG 或 WebP 图片。'
      case 'animated_image_not_allowed':
        return '不支持动态图片，请上传静态图片。'
      case 'upload_rate_limited':
        return '今天上传的图片太多了，请明天再试。'
      case 'media_storage_unavailable':
        return '图片存储暂时不可用，请稍后再试。'
      case 'unauthorized':
        return '请先登录后再上传图片。'
      default:
        return '图片上传失败，请稍后再试。'
    }
  }
  return '图片上传失败，请稍后再试。'
}

function formatLimit(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${Number.isInteger(mb) ? mb : mb.toFixed(1)}MB`
  return `${Math.round(bytes / 1024)}KB`
}

function compressionError(error: unknown, maxOutputBytes: number): string {
  if (error instanceof ImageCompressionError) {
    if (error.code === 'input_too_large') return '原图不能超过 10MB。'
    if (error.code === 'output_too_large') {
      return `压缩后仍超过 ${formatLimit(maxOutputBytes)}，请换一张图片。`
    }
    if (error.code === 'animated_image_not_allowed') return '不支持动态图片，请上传静态图片。'
    return '图片处理失败，请换一张图片重试。'
  }
  return '图片处理失败，请换一张图片重试。'
}

export function ImageUploadField({
  value,
  onChange,
  max = 1,
  label = '图片',
  buttonText = '上传图片',
  hint,
  crop = false,
  cropAspect = 16 / 9,
  cropTitle = '裁剪活动封面',
  cropEyebrow = 'CROP COVER',
  cropFileName = 'event-cover',
  targetBytes,
  maxOutputBytes = MAX_OUTPUT_IMAGE_BYTES,
  maxWidthOrHeight,
  onBusyChange,
}: {
  value: string[]
  onChange: (next: string[]) => void
  max?: number
  label?: string
  buttonText?: string
  hint?: string
  crop?: boolean
  cropAspect?: number
  cropTitle?: string
  cropEyebrow?: string
  cropFileName?: string
  targetBytes?: number
  maxOutputBytes?: number
  maxWidthOrHeight?: number
  onBusyChange?: (busy: boolean) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [cropBusy, setCropBusy] = useState(false)
  const [error, setError] = useState('')
  const [cropSource, setCropSource] = useState<{ url: string } | null>(null)

  useEffect(
    () => () => {
      if (cropSource) URL.revokeObjectURL(cropSource.url)
    },
    [cropSource],
  )

  useEffect(() => {
    onBusyChange?.(busy || cropBusy || Boolean(cropSource))
  }, [busy, cropBusy, cropSource, onBusyChange])

  const closeCrop = () => {
    if (cropBusy) return
    setCropSource((current) => {
      if (current) URL.revokeObjectURL(current.url)
      return null
    })
  }

  const chooseFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    if (max > 1 && value.length + files.length > max) {
      setError(`最多上传 ${max} 张图片。`)
      return
    }

    if (crop) {
      const file = files[0]
      if (file.size > MAX_INPUT_IMAGE_BYTES) {
        setError('原图不能超过 10MB。')
        return
      }
      setBusy(true)
      setError('')
      try {
        await ensureStaticImage(file)
        setCropSource({ url: URL.createObjectURL(file) })
      } catch (cropError) {
        setError(
          cropError instanceof ImageCompressionError
            ? compressionError(cropError, maxOutputBytes)
            : '图片处理失败，请换一张图片重试。',
        )
      } finally {
        setBusy(false)
      }
      return
    }

    setBusy(true)
    setError('')
    try {
      const uploaded: string[] = []
      for (const file of files) {
        if (file.size > MAX_INPUT_IMAGE_BYTES) {
          setError('原图不能超过 10MB。')
          return
        }
        const compressed = await compressImage(file, {
          targetBytes,
          maxOutputBytes,
          maxWidthOrHeight,
        })
        const result = await apiUploadImage(compressed)
        uploaded.push(result.url)
      }
      onChange(max === 1 ? uploaded.slice(0, 1) : [...value, ...uploaded])
    } catch (uploadErrorValue) {
      setError(
        uploadErrorValue instanceof ImageCompressionError
          ? compressionError(uploadErrorValue, maxOutputBytes)
          : uploadError(uploadErrorValue),
      )
    } finally {
      setBusy(false)
    }
  }

  const confirmCrop = async (area: Area) => {
    if (!cropSource || cropBusy) return
    setCropBusy(true)
    setError('')
    try {
      const cropped = await cropImageToFile(cropSource.url, area, cropFileName)
      const compressed = await compressImage(cropped, {
        targetBytes,
        maxOutputBytes,
        maxWidthOrHeight,
      })
      const result = await apiUploadImage(compressed)
      onChange(max === 1 ? [result.url] : [...value, result.url])
      URL.revokeObjectURL(cropSource.url)
      setCropSource(null)
    } catch (cropError) {
      setError(
        cropError instanceof ImageCompressionError
          ? compressionError(cropError, maxOutputBytes)
          : uploadError(cropError),
      )
      URL.revokeObjectURL(cropSource.url)
      setCropSource(null)
    } finally {
      setCropBusy(false)
    }
  }

  return (
    <div className="field image-upload-field">
      <span>
        {label}
        {max > 1 && `（${value.length}/${max}）`}
      </span>
      <div className="image-upload-grid">
        {value.map((url, index) => (
          <div className="image-upload-item" key={`${url}-${index}`}>
            <img src={url} alt={`${label} ${index + 1}`} />
            <button
              type="button"
              className="image-upload-remove"
              onClick={() => onChange(value.filter((_, current) => current !== index))}
              aria-label="移除图片"
            >
              <Icon name="close" size={13} />
            </button>
          </div>
        ))}
      </div>
      <input
        ref={inputRef}
        className="image-upload-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={max > 1}
        disabled={busy || cropBusy || Boolean(cropSource) || (max > 1 && value.length >= max)}
        onChange={(event) => void chooseFiles(event)}
      />
      <button
        type="button"
        className="secondary-button image-upload-button"
        onClick={() => inputRef.current?.click()}
        disabled={busy || cropBusy || Boolean(cropSource) || (max > 1 && value.length >= max)}
      >
        <Icon name="plus" size={14} />
        {busy ? '正在处理…' : buttonText}
      </button>
      {hint && <p className="field-hint">{hint}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {cropSource && (
        <ImageCropModal
          imageUrl={cropSource.url}
          aspect={cropAspect}
          busy={cropBusy}
          title={cropTitle}
          eyebrow={cropEyebrow}
          onCancel={closeCrop}
          onConfirm={(area) => void confirmCrop(area)}
        />
      )}
    </div>
  )
}
