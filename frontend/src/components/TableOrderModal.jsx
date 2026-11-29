import { useState } from "react";
import api, { errorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import OrderComposer from "./OrderComposer";
import OrderPanel from "./OrderPanel";
import { Modal } from "./ui";

/** Click a table: edit its open order, or start a new one if it is free. */
export default function TableOrderModal({ table, onClose, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [createdId, setCreatedId] = useState(null);
  const openId = createdId || table.activeOrder?.id;

  if (openId) return <OrderPanel orderId={openId} onClose={onClose} onChanged={onChanged} />;

  async function create(payload) {
    setBusy(true);
    try {
      const res = await api.post("/orders", { tableId: table.id, ...payload });
      toast.success(`Order #${res.data.id} sent to the kitchen`);
      onChanged?.();
      setCreatedId(res.data.id);
    } catch (e) {
      toast.error(errorMessage(e));
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`New order · Table ${table.tableNumber}`} wide bare onClose={onClose}>
      <OrderComposer submitLabel="Send to kitchen" withNotes busy={busy} onSubmit={create} />
    </Modal>
  );
}
