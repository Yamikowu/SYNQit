import { fireEvent, screen } from '@testing-library/react';

export function openAiSource() {
  const changeSource = screen.queryByRole('button', { name: '更換節奏' });
  if (changeSource) fireEvent.click(changeSource);
  const ai = screen.queryByRole('button', { name: /用 AI 建立節奏/ });
  if (ai) fireEvent.click(ai);
  else screen.getByRole('heading', { name: '用 AI 建立節奏' });
}

export async function openAiOptions() {
  openAiSource();
  const advanced = screen.getByText('進階設定');
  if (!advanced.closest('details')?.open) fireEvent.click(advanced);
  fireEvent.click(await screen.findByRole('button', { name: '直接選條件' }));
}

export async function openModelDetails(fixture = false) {
  fireEvent.click(screen.getByText(fixture ? '範例資料' : 'AI 對話與技術詳情'));
  return screen.findByRole('region', { name: fixture ? '範例資料詳情' : 'LLM 對話' });
}
