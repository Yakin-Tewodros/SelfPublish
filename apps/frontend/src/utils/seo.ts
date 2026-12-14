export function setPageMetadata(title: string, description: string) {
  document.title = title;
  let descriptionTag = document.querySelector<HTMLMetaElement>(
    'meta[name="description"]',
  );
  if (!descriptionTag) {
    descriptionTag = document.createElement('meta');
    descriptionTag.name = 'description';
    document.head.append(descriptionTag);
  }
  descriptionTag.content = description;
}
