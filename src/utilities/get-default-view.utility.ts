export function getDefaultView(document: Document): Window {
  const defaultView = document.defaultView;
  if (defaultView === null) {
    throw new Error('Expected the document to have a default view');
  }

  return defaultView;
}
