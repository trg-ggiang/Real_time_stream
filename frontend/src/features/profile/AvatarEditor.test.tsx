// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AvatarContext, AvatarEditor } from "./AvatarEditor";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("previews locally and uploads only after confirmation", async () => {
  const update = vi.fn(),
    finish = vi.fn();
  const fetcher = vi
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://example.org/avatar.jpg" }),
    });
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("URL", {
    createObjectURL: () => "blob:test",
    revokeObjectURL: vi.fn(),
  });
  render(
    <AvatarContext.Provider value={{ update }}>
      <AvatarEditor token="student" finish={finish} />
    </AvatarContext.Provider>,
  );
  const input = screen.getByLabelText("Chọn ảnh đại diện");
  fireEvent.change(input, {
    target: { files: [new File(["test"], "test.txt", { type: "text/plain" })] },
  });
  expect(screen.getByRole("alert").textContent).toContain("5 MB");
  fireEvent.change(input, {
    target: { files: [new File(["test"], "test.jpg", { type: "image/jpeg" })] },
  });
  expect(screen.getByRole("img").getAttribute("src")).toBe("blob:test");
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Lưu ảnh"));
  await waitFor(() => expect(finish).toHaveBeenCalledOnce());
  expect(fetcher.mock.calls[0][0]).toBe("/api/media/images/avatar");
  expect(update).toHaveBeenCalledWith("https://example.org/avatar.jpg");
});
