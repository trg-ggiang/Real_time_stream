import { useRef, useState, type PointerEvent, type KeyboardEvent } from "react";

type Size = { width: number; height: number };
type Drag = Size & { x: number; y: number; pointerId: number };

export function useAssistantSize() {
  const [size, setSize] = useState<Size>();
  const [compact, setCompact] = useState(false);
  const drag = useRef<Drag | undefined>(undefined);
  const resize = (width: number, height: number) => {
    const mobile = window.innerWidth <= 540;
    setCompact(false);
    setSize({
      width: Math.min(Math.max(320, width), window.innerWidth - 32),
      height: Math.min(
        Math.max(340, height),
        window.innerHeight - (mobile ? 0 : 52),
      ),
    });
  };
  function start(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    const { width, height } =
      e.currentTarget.parentElement!.getBoundingClientRect();
    drag.current = {
      width,
      height,
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    resize(d.width + d.x - e.clientX, d.height + d.y - e.clientY);
  }
  function key(e: KeyboardEvent<HTMLElement>) {
    if (
      !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home"].includes(
        e.key,
      )
    )
      return;
    e.preventDefault();
    if (e.key === "Home") {
      setCompact(false);
      setSize(undefined);
      return;
    }
    const { width, height } =
      e.currentTarget.parentElement!.getBoundingClientRect();
    resize(
      width + (e.key === "ArrowLeft" ? 20 : e.key === "ArrowRight" ? -20 : 0),
      height + (e.key === "ArrowUp" ? 20 : e.key === "ArrowDown" ? -20 : 0),
    );
  }
  return {
    size,
    compact,
    setCompact,
    grip: {
      onPointerDown: start,
      onPointerMove: move,
      onLostPointerCapture: () => {
        drag.current = undefined;
      },
      onKeyDown: key,
    },
  };
}
