// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ClubSearch } from "./ClubSearch";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
function setup() {
  vi.useFakeTimers();
  render(<MemoryRouter><Routes><Route path="/" element={<ClubSearch />} />
    <Route path="/clubs/abc" element={<div>Hồ sơ</div>} /></Routes></MemoryRouter>);
  return screen.getByRole("combobox");
}
const response = (name: string) => Response.json({page:1, limit:12, total:1, hasMore:false, items:[{club_id:"abc", name}]});
it("debounces typing, dismisses and opens a selected profile", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response("Photography"));
  vi.stubGlobal("fetch", fetch);
  const input = setup();
  fireEvent.change(input, { target: { value: "chụp" } });
  fireEvent.change(input, { target: { value: "chụp ảnh" } });
  expect(fetch).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(810));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("option").textContent).toContain("Photography");
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.click(input);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.submit(input.closest("form")!);
  expect(screen.getByText("Hồ sơ")).toBeTruthy();
});
it("ignores late responses when the query changes", async () => {
  let finish!: (r: Response) => void;
  vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(response("Đàn Guitar")));
  const input = setup();
  fireEvent.change(input, { target: { value: "chụp" } });
  await act(() => vi.advanceTimersByTimeAsync(810));
  fireEvent.change(input, { target: { value: "đàn" } });
  await act(() => vi.advanceTimersByTimeAsync(810));
  await act(async () => { finish(response("Photography")); });
  expect(screen.getByRole("option").textContent).toContain("Guitar");
});


it("searches display names without any AI requests", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({page:1,limit:12,total:0,hasMore:false,items:[]}))
    .mockResolvedValueOnce(Response.json({items:[{club_id:"345d985e-172d-5a6a-a5a0-921de22ddbf6",name:"CLB Nhiếp ảnh Khung Hình"}]}));
  vi.stubGlobal("fetch",fetch);
  fireEvent.change(setup(),{target:{value:"Photo"}});
  await act(()=>vi.advanceTimersByTimeAsync(400));
  expect(fetch.mock.calls.every(([url])=>url.includes("/clubs?"))).toBe(true);
  expect(screen.getByRole("option").textContent).toContain("RMIT Photography Club");
});
