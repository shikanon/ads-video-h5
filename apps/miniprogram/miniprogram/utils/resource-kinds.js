const { collectionOf } = require('./media-collections');

const isRenderPart = item => Boolean(item.productionOnly || / · 节点\d+（无声）$/u.test(item.name || ''));
const isReviewPreview = item => Boolean(item.reviewPreview || / · 20秒样片$/u.test(item.name || ''));
const isProduct = item => !isRenderPart(item) && (item.kind === 'sticker-pack' || item.kind === 'image' || item.kind === 'audio' || isReviewPreview(item));
const isFilm = item => !isRenderPart(item) && !isProduct(item);

function isInputMaterial(item, generatedIds) {
  if (item.character || collectionOf(item) !== 'library') return false;
  if (item.archive || item.libraryCollection === 'library') return true;
  return item.origin !== 'generated' && !generatedIds.has(item.id);
}

module.exports = { isRenderPart, isReviewPreview, isProduct, isFilm, isInputMaterial };
