import { useRef, useState, type ChangeEvent } from 'react'
import { Icon } from './Icon'
import { ApiError, apiUploadImage } from '../lib/api'
import {
  ImageCompressionError,
  MAX_INPUT_IMAGE_BYTES,
  compressImage,
} from '../lib/compressImage'

function uploadError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'file_too_large':
        return '单张图片不能超过 2MB。'
      case 'unsupported_image_type':
        return '只支持 JPG、PNG 或 WebP 图片。'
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

function compressionError(error: unknown): string {
  if (error instanceof ImageCompressionError) {
    if (error.code === 'input_too_large') return '原图不能超过 10MB。'
    if (error.code === 'output_too_large') return '压缩后仍超过 2MB，请换一张图片。'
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
}: {
  value: string[]
  onChange: (next: string[]) => void
  max?: number
  label?: string
  buttonText?: string
  hint?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const chooseFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    if (value.length + files.length > max) {
      setError(`最多上传 ${max} 张图片。`)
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
        const compressed = await compressImage(file)
        const result = await apiUploadImage(compressed)
        uploaded.push(result.url)
      }
      onChange([...value, ...uploaded])
    } catch (uploadErrorValue) {
      setError(
        uploadErrorValue instanceof ImageCompressionError
          ? compressionError(uploadErrorValue)
          : uploadError(uploadErrorValue),
      )
    } finally {
      setBusy(false)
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
        disabled={busy || value.length >= max}
        onChange={(event) => void chooseFiles(event)}
      />
      <button
        type="button"
        className="secondary-button image-upload-button"
        onClick={() => inputRef.current?.click()}
        disabled={busy || value.length >= max}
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
    </div>
  )
}
