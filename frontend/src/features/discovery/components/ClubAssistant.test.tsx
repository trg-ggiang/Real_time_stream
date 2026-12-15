// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ClubAssistant } from "./ClubAssistant";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function open() {
  render(
    <MemoryRouter>
      <ClubAssistant />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Hỏi uniCircle AI" }));
}
it("waits for submit, keeps references on follow-up, resets history", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        answer: "Gợi ý HUROS",
        clubIds: ["id"],
        cards: [
          { name: "HUROS", detail: "Xem CLB", path: "/clubs/id", image: "" },
        ],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ answer: "Chưa có lịch", clubIds: ["id"], cards: [] }),
    );
  vi.stubGlobal("fetch", fetch);
  open();
  const box = screen.getByRole("textbox");
  fireEvent.change(box, { target: { value: "robot" } });
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.keyDown(box, { key: "Enter" });
  expect((await screen.findByRole("link")).getAttribute("href")).toBe(
    "/clubs/id",
  );
  fireEvent.click(screen.getByText("Hoạt động"));
  await screen.findByText("Chưa có lịch");
  expect(JSON.parse(fetch.mock.calls[1][1].body).context).toEqual(["id"]);
  fireEvent.click(screen.getByLabelText("Cuộc trò chuyện mới"));
  expect(screen.queryByText("Chưa có lịch")).toBeNull();
});
it("handles a rate limit without losing the conversation", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValueOnce(new Response(null, { status: 429 })),
  );
  open();
  fireEvent.click(screen.getByText("Mình chưa biết nên chọn CLB nào"));
  await screen.findByText(/Thử lại sau một phút/);
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("sends a quick reply with the previous goal and public club references", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        answer: "Bạn có thể thử đọc sách.",
        cards: [],
        clubIds: ["abc"],
        goal: "quiet",
        followUp: "Bạn muốn thử gì?",
        choices: ["Tự tin hơn"],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ answer: "Thử tranh biện", cards: [], clubIds: [] }),
    );
  vi.stubGlobal("fetch", api);
  open();
  fireEvent.click(screen.getByText("Mình chưa biết nên chọn CLB nào"));
  fireEvent.click(await screen.findByRole("button", { name: "Tự tin hơn" }));
  await screen.findByText("Thử tranh biện");
  expect(JSON.parse(api.mock.calls[1][1].body)).toEqual({
    question: "Tự tin hơn",
    context: ["abc"],
    previousGoal: "quiet",
  });
  expect(screen.queryByRole("button", { name: "Tự tin hơn" })).toBeNull();
});

it("keeps the draft and restores the previous size after compact mode", () => {
  open();
  const dialog = screen.getByRole("dialog");
  const grip = screen.getByLabelText(/Đổi kích thước/);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Tư vấn CLB" },
  });
  fireEvent.keyDown(grip, { key: "ArrowLeft" });
  expect(dialog.style.width).toBe("320px");
  fireEvent.click(screen.getByLabelText("Thu nhỏ khung chat"));
  expect(dialog.dataset.compact).toBe("true");
  fireEvent.click(screen.getByLabelText("Khôi phục kích thước"));
  expect(dialog.style.width).toBe("320px");
  expect(screen.getByDisplayValue("Tư vấn CLB")).toBeTruthy();
  fireEvent.keyDown(grip, { key: "Home" });
  expect(dialog.style.width).toBe("");
});
