// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { HelpPage } from './HelpPage';
import { ReportIssuePage } from './ReportIssuePage';
import { MyReportsPage } from './MyReportsPage';
import { ReportContent } from './SupportShared';
import { accountRequest } from '../../shared/api/account-http';
import type { SupportReport } from './support-api';
import { AdminSupportDetail } from '../admin/pages/AdminSupport';

vi.mock('../../shared/api/account-http', () => ({ accountRequest: vi.fn() }));
const item: SupportReport = { report_id: 'b0f46f64-eafb-40d7-8eba-a441d8e44cc4', category: 'meetings', title: 'Microphone không hoạt động',
  description: 'Không bật được microphone khi tham gia phòng họp của CLB.', steps: 'Mở phòng rồi bật microphone.', page_path: '/workspace',
  priority: 'normal', created_at: '2026-11-25T08:00:00Z',
  reporter: { user_id: 'student', display_name: 'Minh Hải', email: 'test@example.com' } };
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function fillReport() {
  fireEvent.change(screen.getByLabelText(/Bạn gặp vấn đề ở đâu/), { target: { value: 'meetings' } });
  fireEvent.change(screen.getByLabelText(/Tiêu đề sự cố/), { target: { value: item.title } });
  fireEvent.change(screen.getByLabelText(/Mô tả chi tiết/), { target: { value: item.description } });
}

it('filters real help questions with accent-insensitive search and topic selection', () => {
  render(<MemoryRouter><HelpPage signedIn /></MemoryRouter>);
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm kiếm hướng dẫn' }), { target: { value: 'camera' } });
  expect(screen.getByText('Vì sao camera hoặc microphone không hoạt động?')).toBeTruthy();
  expect(screen.queryByText('Làm thế nào để tham gia một câu lạc bộ?')).toBeNull();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzzzzzz' } });
  expect(screen.getByText('Chưa tìm thấy hướng dẫn phù hợp')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả hướng dẫn' }));
  fireEvent.click(screen.getByRole('button', { name: 'Phòng họp trực tuyến' }));
  expect(screen.getByRole('status').textContent).toContain('2 hướng dẫn');
});

it('requires login before showing a report form or requesting history', () => {
  render(<MemoryRouter><ReportIssuePage /></MemoryRouter>);
  expect(screen.queryByRole('form', { name: 'Báo cáo sự cố' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Đăng nhập' }).getAttribute('href')).toContain('returnTo=%2Freport-issue');
  expect(accountRequest).not.toHaveBeenCalled();
});

it('rejects incomplete form content without sending a request', () => {
  render(<MemoryRouter><ReportIssuePage token="test-token" /></MemoryRouter>);
  fireEvent.submit(screen.getByRole('form', { name: 'Báo cáo sự cố' }));
  expect(screen.getByRole('alert').textContent).toContain('ít nhất 20 ký tự');
  expect(accountRequest).not.toHaveBeenCalled();
});

it('keeps the draft and retry UUID after an unconfirmed send, and only shows receipt after success', async () => {
  vi.mocked(accountRequest).mockRejectedValueOnce(new Error('Kết nối gián đoạn')).mockResolvedValueOnce({ item });
  const onReportSent = vi.fn();
  render(<MemoryRouter><ReportIssuePage token="test-token" displayName="Minh Hải" onReportSent={onReportSent} /></MemoryRouter>);
  fillReport();
  fireEvent.submit(screen.getByRole('form', { name: 'Báo cáo sự cố' }));
  await screen.findByRole('alert');
  expect((screen.getByLabelText(/Mô tả chi tiết/) as HTMLTextAreaElement).value).toBe(item.description);
  expect(screen.queryByText('Đã tiếp nhận báo cáo của bạn')).toBeNull();
  expect(onReportSent).not.toHaveBeenCalled();
  fireEvent.submit(screen.getByRole('form', { name: 'Báo cáo sự cố' }));
  await screen.findByText('Đã tiếp nhận báo cáo của bạn');
  const calls = vi.mocked(accountRequest).mock.calls;
  expect(calls).toHaveLength(2);
  const first = JSON.parse(String(calls[0][2]?.body)), second = JSON.parse(String(calls[1][2]?.body));
  expect(first.report_id).toBe(second.report_id);
  expect(first).not.toHaveProperty('reporter_id');
  expect(onReportSent).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/chuông thông báo/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /Xem báo cáo/ }).getAttribute('href')).toBe(`/help/reports/${item.report_id}`);
});

it('locks duplicate submissions while the first report is being saved', async () => {
  let resolve!: (value: unknown) => void;
  vi.mocked(accountRequest).mockReturnValue(new Promise(yes => { resolve = yes; }));
  render(<MemoryRouter><ReportIssuePage token="test-token" /></MemoryRouter>);
  fillReport();
  const form = screen.getByRole('form', { name: 'Báo cáo sự cố' });
  fireEvent.submit(form); fireEvent.submit(form);
  expect(accountRequest).toHaveBeenCalledTimes(1);
  expect((screen.getByRole('button', { name: /Đang gửi báo cáo/ }) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => resolve({ item }));
});

it('shows submitted content without legacy status or response and renders user HTML as text', async () => {
  vi.mocked(accountRequest).mockResolvedValue({ item: { ...item, status: 'resolved', admin_response: 'Phản hồi cũ.' } });
  render(<MemoryRouter initialEntries={[`/help/reports/${item.report_id}`]}><Routes><Route path="/help/reports/:id" element={<MyReportsPage token="test-token" />} /></Routes></MemoryRouter>);
  await screen.findByText(item.description);
  expect(screen.queryByText('Phản hồi cũ.')).toBeNull();
  expect(screen.queryByText('Đã giải quyết')).toBeNull();
  cleanup();
  const { container } = render(<ReportContent report={{ ...item, description: '<img src=x onerror=alert(1)>' }} />);
  expect(container.querySelector('img')).toBeNull();
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
});

it('shows the reporter and report content in an admin read-only view', async () => {
  vi.mocked(accountRequest).mockResolvedValue({ item });
  render(<MemoryRouter initialEntries={[`/admin/support-reports/${item.report_id}`]}><Routes><Route path="/admin/support-reports/:id" element={<AdminSupportDetail token="admin-token" />} /></Routes></MemoryRouter>);
  await screen.findByText(item.description);
  expect(screen.getByText('Minh Hải')).toBeTruthy();
  expect(screen.queryByRole('form')).toBeNull();
  expect(accountRequest).toHaveBeenCalledTimes(1);
});
