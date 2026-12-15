import { useId, useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import { FileUp, Trash2 } from 'lucide-react';
import { acceptedFileTypes, formatFileSize, uploadProfiles, validateUploadFile, type UploadProfile } from '../../lib/uploadValidation';

type Props = {
  profile: UploadProfile;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
  label: string;
};

export function UploadFilePicker({ profile, file, onChange, disabled = false, label }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const rules = uploadProfiles[profile];

  function choose(next: File | null) {
    setError('');
    if (!next) return;
    const validationError = validateUploadFile(next, profile);
    if (validationError) {
      setError(validationError);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    onChange(next);
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    choose(event.target.files?.[0] ?? null);
    event.target.value = '';
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) choose(event.dataTransfer.files?.[0] ?? null);
  }

  return <div className="upload-picker">
    <span className="upload-picker-label" id={`${inputId}-label`}>{label}</span>
    <label
      className={`upload-picker-drop${dragging ? ' upload-picker-dragging' : ''}${disabled ? ' upload-picker-disabled' : ''}`}
      htmlFor={inputId}
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        id={inputId}
        className="upload-picker-input"
        type="file"
        accept={acceptedFileTypes(profile)}
        disabled={disabled}
        aria-labelledby={`${inputId}-label`}
        aria-describedby={`${inputId}-help${error ? ` ${inputId}-error` : ''}`}
        onChange={onInputChange}
      />
      <FileUp size={22} aria-hidden="true" />
      <span><strong>{file ? 'Remplacer le fichier' : 'Choisir un fichier'}</strong><br />ou le déposer ici</span>
      <small id={`${inputId}-help`}>{rules.label} · jusqu’à {formatFileSize(rules.maxBytes)}</small>
    </label>
    {file && <div className="upload-picker-selected" role="status">
      <span><strong>{file.name}</strong><small>{formatFileSize(file.size)}</small></span>
      <button type="button" className="upload-picker-remove" disabled={disabled} aria-label={`Retirer ${file.name}`} onClick={() => { onChange(null); setError(''); if (inputRef.current) inputRef.current.value = ''; }}>
        <Trash2 size={17} aria-hidden="true" /> Retirer
      </button>
    </div>}
    {error && <p className="upload-picker-error" id={`${inputId}-error`} role="alert">{error}</p>}
  </div>;
}
