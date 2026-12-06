import { Doodle } from '../../components/Doodle';
import { Sticker } from '../../components/ui';
import type { Mode } from '../../lib/routes';

/** 走路用線條小狗走路的貼圖，其他交通工具沒有官方貼圖，用原創的 Q 版圖。 */
export function Vehicle({ mode, size, moving }: { mode: Mode; size: number; moving?: boolean }) {
  if (mode === 'walk') return <Sticker name="walk" size={size} animated={moving} />;
  return <Doodle name={mode === 'car' ? 'car' : mode} size={size} />;
}
