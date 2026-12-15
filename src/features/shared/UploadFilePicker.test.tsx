import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UploadFilePicker } from './UploadFilePicker';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container?.remove();
  container = null;
});

function render(node: ReactNode) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container;
}

describe('UploadFilePicker', () => {
  it('transmet au formulaire un fichier valide sélectionné', () => {
    const onChange = vi.fn();
    const host = render(<UploadFilePicker profile="resource" label="Document privé" file={null} onChange={onChange} />);
    const input = host.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    const selected = new File(['contenu'], 'cours.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { configurable: true, value: [selected] });
    act(() => input?.dispatchEvent(new Event('change', { bubbles: true })));
    expect(onChange).toHaveBeenCalledWith(selected);
  });

  it('affiche un message et ne transmet pas un fichier dont le type contredit son extension', () => {
    const onChange = vi.fn();
    const host = render(<UploadFilePicker profile="resource" label="Document privé" file={null} onChange={onChange} />);
    const input = host.querySelector('input[type="file"]');
    const incorrect = new File(['contenu'], 'cours.pdf', { type: 'image/png' });
    Object.defineProperty(input, 'files', { configurable: true, value: [incorrect] });
    act(() => input?.dispatchEvent(new Event('change', { bubbles: true })));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Format refusé');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('permet de retirer le fichier sélectionné', () => {
    const onChange = vi.fn();
    const selected = new File(['contenu'], 'cours.pdf', { type: 'application/pdf' });
    const host = render(<UploadFilePicker profile="resource" label="Document privé" file={selected} onChange={onChange} />);
    const button = host.querySelector('button[aria-label="Retirer cours.pdf"]');
    act(() => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
