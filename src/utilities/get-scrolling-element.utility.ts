export function getScrollingElement(document: Document): Element {
  const scrollingElement = document.scrollingElement;
  if (scrollingElement === null) {
    throw new Error('Expected the document to have a scrolling element');
  }

  return scrollingElement;
}
