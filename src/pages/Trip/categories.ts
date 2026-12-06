import type { StickerName } from '../../components/ui';
import type { ItemCategory } from '../../lib/api';

export const ITEM_CATEGORIES: Record<ItemCategory, { label: string; sticker: StickerName; tint: string }> = {
  sight: { label: '景點', sticker: 'cheer', tint: '#e8f6dc' },
  food: { label: '餐廳', sticker: 'waiter', tint: '#ffeccc' },
  lodging: { label: '住宿', sticker: 'bed', tint: '#fde3dc' },
  airport: { label: '機場', sticker: 'backpack', tint: '#dff1fb' },
  transport: { label: '交通', sticker: 'dash', tint: '#e6e9fb' },
  shopping: { label: '購物', sticker: 'gift', tint: '#fbe1ef' },
  other: { label: '其他', sticker: 'bench', tint: '#fffdf8' },
};
