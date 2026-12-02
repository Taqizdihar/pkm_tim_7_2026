const pendingMutations = new Set<symbol>();
const editedForms = new WeakSet<HTMLFormElement>();

export function beginAppMutation() {
  const request = Symbol();
  pendingMutations.add(request);
  return () => { pendingMutations.delete(request); };
}

export function trackEditedForm(event: Event) {
  if (!(event.target instanceof HTMLElement)) return;
  const form = event.target.closest('form');
  if (form) editedForms.add(form);
}

export function isAppUpdateBlocked() {
  if (pendingMutations.size || location.pathname === '/change-password') return true;
  if (document.querySelector('dialog[open], [data-tutorial-stage], .consultation-photo-form, [data-screen="edit_profile"]')) return true;
  const question = document.querySelector<HTMLTextAreaElement>('#consultation-question');
  if (question?.value.trim()) return true;
  return Array.from(document.forms).some(form =>
    !form.classList.contains('consultation-composer') && editedForms.has(form));
}
