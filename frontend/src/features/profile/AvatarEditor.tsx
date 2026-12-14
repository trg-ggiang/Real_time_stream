import { createContext, useContext, useEffect, useRef, useState } from "react";
import { User } from "@phosphor-icons/react/dist/csr/User";
import { ImageFilePicker } from "../../shared/components/ImageFilePicker";
import { accountRequest } from "../../shared/api/account-http";
import { useUnsavedChanges } from "../../shared/lib/use-unsaved-changes";

export const AvatarContext = createContext<{
  url?: string | null;
  update: (url: string) => void;
}>({ update: () => {} });

export function AvatarEditor({
  token,
  finish,
}: {
  token: string;
  finish?: () => void;
}) {
  const avatar = useContext(AvatarContext);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const request = useRef<AbortController | null>(null);
  useUnsavedChanges(Boolean(file));
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);

  function choose(next?: File) {
    setError("");
    setSaved(false);
    setPreview("");
    setFile(undefined);
    if (!next) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(next.type) ||
      !next.size ||
      next.size > 5242880
    ) {
      setError("Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.");
      return;
    }
    setFile(next);
  }

  async function save() {
    if (!file || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const result = await accountRequest<{ url: string }>(
        token,
        "media/images/avatar",
        {
          method: "POST",
          body,
          signal: controller.signal,
          timeoutMs: 90000,
        },
      );
      if (controller.signal.aborted) return;
      avatar.update(result.url);
      choose();
      setSaved(true);
      finish?.();
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "Không lưu được ảnh.",
        );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const photo = preview || avatar.url;
  return (
    <section className="pf-avatar" aria-label="Ảnh đại diện">
      {finish && <h1>Thêm ảnh đại diện</h1>}
      <div className="pf-portrait">
        {photo ? (
          <img
            src={photo}
            alt="Ảnh đại diện"
            onError={() => {
              if (preview) {
                choose();
                setError("Không đọc được ảnh. Hãy chọn ảnh khác.");
              }
            }}
          />
        ) : (
          <User size={72} aria-hidden="true" />
        )}
        <ImageFilePicker
          aria-label="Chọn ảnh đại diện"
          busy={busy}
          hasImage={!!photo}
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const input = event.currentTarget;
            if (input.files?.[0]) choose(input.files[0]);
            input.value = "";
          }}
        />
      </div>
      {error && (
        <p className="pf-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="pf-success" role="status">
          Đã cập nhật ảnh đại diện.
        </p>
      )}
      {file && <small>Ảnh đại diện sẽ hiển thị công khai.</small>}
      {(finish || file) && (
        <div className="pf-photo-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              choose();
              finish?.();
            }}
          >
            {finish ? "Bỏ qua" : "Hủy"}
          </button>
          {file && (
            <button type="button" disabled={busy || !preview} onClick={save}>
              {busy ? "Đang lưu…" : "Lưu ảnh"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
