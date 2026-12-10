"use client";

import { useState } from "react";
import { RequestFailed } from "@/lib/client";
import { Button, Field, TextArea } from "./ui";
import { Dialog } from "./overlays";
import type { Flashcard } from "@/lib/types";

/* Add / edit flashcard dialog (spec §6.5: add item manually, edit item). */

export function CardEditorDialog({
  open,
  mode,
  initialFront,
  initialBack,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "add" | "edit";
  initialFront: string;
  initialBack: string;
  onClose: () => void;
  onSubmit: (front: string, back: string) => Promise<Flashcard | null>;
}) {
  const [front, setFront] = useState(initialFront);
  const [back, setBack] = useState(initialBack);
  const [errors, setErrors] = useState<{ front?: string; back?: string }>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const fe: typeof errors = {};
    if (front.trim().length < 2) fe.front = "Write the front of the card (the prompt).";
    if (back.trim().length < 1) fe.back = "Write the back of the card (the answer).";
    setErrors(fe);
    if (Object.keys(fe).length > 0) return;
    setBusy(true);
    try {
      const card = await onSubmit(front.trim(), back.trim());
      if (card) onClose();
    } catch (err) {
      setErrors({
        front: err instanceof RequestFailed ? err.message : "Couldn’t save the card.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={mode === "edit" ? "Edit card" : "Add a card"}
      description="One clear learning objective per card works best."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={save}>Save card</Button>
      </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Front (prompt)" htmlFor="ce-front" error={errors.front} required>
          <TextArea
            id="ce-front"
            value={front}
            onChange={(e) => setFront(e.target.value)}
            invalid={Boolean(errors.front)}
          />
        </Field>
        <Field label="Back (answer)" htmlFor="ce-back" error={errors.back} required>
          <TextArea
            id="ce-back"
            value={back}
            onChange={(e) => setBack(e.target.value)}
            invalid={Boolean(errors.back)}
          />
        </Field>
      </div>
    </Dialog>
  );
}
