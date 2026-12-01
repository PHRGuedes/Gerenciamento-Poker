"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { createPlayerAction, updatePlayerAction } from "@/actions/players";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/utils/formatters";

const FUNCTION_OPTIONS = [
  { value: "jogador", label: "Jogador" },
  { value: "socio_gestor", label: "Sócio-Gestor" },
  { value: "gestor", label: "Gestor" },
];

export function PlayerFormModal({ isOpen, onClose, player, onSuccess }) {
  const isEditing = Boolean(player?.id);
  const toast = useToast();

  const [formData, setFormData] = useState({
    nome: player?.nome ?? "",
    nick: player?.nick ?? "",
    id_suprema: player?.id_suprema ?? "",
    telefone: player?.telefone ?? "",
    funcao: player?.funcao ?? "jogador",
    limite_fiado:
      player?.limite_fiado !== undefined && player?.limite_fiado !== null
        ? String(Number(player.limite_fiado))
        : "0",
    observacoes: player?.observacoes ?? "",
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formError) {
      setFormError(null);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const errors = {};
    if (!formData.nome.trim()) {
      errors.nome = "Informe o nome do jogador.";
    }
    if (!formData.nick.trim()) {
      errors.nick = "Informe o nick na Suprema.";
    }
    if (!formData.id_suprema.trim()) {
      errors.id_suprema = "Informe o ID Suprema.";
    }

    const parsedLimit = Number(String(formData.limite_fiado).replace(",", "."));
    if (Number.isNaN(parsedLimit) || parsedLimit < 0) {
      errors.limite_fiado = "Informe um valor numérico maior ou igual a zero.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Corrija os campos destacados para continuar.");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const result = isEditing
        ? await updatePlayerAction(player.id, formData)
        : await createPlayerAction(formData);

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível salvar os dados do jogador.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        isEditing
          ? `Dados de "${result.data.nick}" atualizados com sucesso.`
          : `Jogador "${result.data.nick}" cadastrado com sucesso.`
      );
      onSuccess?.(result.data, isEditing);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao salvar jogador. Tente novamente.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title={isEditing ? `Editar jogador — ${player.nick}` : "Novo Jogador"}
      description={
        isEditing
          ? "Atualize os dados cadastrais e o limite individual de fiado."
          : "Cadastre um novo membro do Clube do Ph na Suprema (ID 66724)."
      }
      size="md"
      footer={
        <>
          <Button
            variant="secondary"
            size="md"
            disabled={submitting}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="player-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            {isEditing ? "Salvar alterações" : "Cadastrar jogador"}
          </Button>
        </>
      }
    >
      <form id="player-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <span>{formError}</span>
          </div>
        )}

        {isEditing && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-xs">
            <span className="text-zinc-400">
              Saldo atual (alterado apenas via Caixa e Fichas):
            </span>
            <span
              className={`money font-bold ${
                Number(player.saldo_atual) < 0
                  ? "text-rose-400"
                  : Number(player.saldo_atual) > 0
                    ? "text-emerald-400"
                    : "text-zinc-200"
              }`}
            >
              {formatCurrency(player.saldo_atual)}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Nome completo *"
            name="nome"
            required
            placeholder="Ex.: Pedro Henrique"
            value={formData.nome}
            onChange={(event) => handleChange("nome", event.target.value)}
            error={fieldErrors.nome}
            disabled={submitting}
          />

          <Input
            label="Nick na Suprema *"
            name="nick"
            required
            placeholder="Ex.: beiyashii"
            value={formData.nick}
            onChange={(event) => handleChange("nick", event.target.value)}
            error={fieldErrors.nick}
            disabled={submitting}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="ID Suprema *"
            name="id_suprema"
            required
            placeholder="Ex.: 1636129"
            inputClassName="font-mono"
            value={formData.id_suprema}
            onChange={(event) => handleChange("id_suprema", event.target.value)}
            error={fieldErrors.id_suprema}
            disabled={submitting}
          />

          <Input
            label="Telefone / WhatsApp"
            name="telefone"
            type="tel"
            placeholder="Ex.: 64 9 9301 2173"
            value={formData.telefone}
            onChange={(event) => handleChange("telefone", event.target.value)}
            error={fieldErrors.telefone}
            disabled={submitting}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Função no clube"
            name="funcao"
            options={FUNCTION_OPTIONS}
            value={formData.funcao}
            onChange={(event) => handleChange("funcao", event.target.value)}
            error={fieldErrors.funcao}
            disabled={submitting}
          />

          <Input
            label="Limite de Fiado (R$)"
            name="limite_fiado"
            type="number"
            min="0"
            step="0.01"
            inputClassName="money"
            placeholder="0.00"
            value={formData.limite_fiado}
            onChange={(event) =>
              handleChange("limite_fiado", event.target.value)
            }
            error={fieldErrors.limite_fiado}
            hint="Valor máximo que o jogador pode ficar negativo."
            disabled={submitting}
          />
        </div>

        <Textarea
          label="Observações"
          name="observacoes"
          rows={3}
          placeholder="Anotações internas sobre perfil de crédito, preferências de jogo ou combinações..."
          value={formData.observacoes}
          onChange={(event) => handleChange("observacoes", event.target.value)}
          error={fieldErrors.observacoes}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
