"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  History,
  Info,
  Plus,
  Save,
  Settings,
  Trash2,
  Users,
} from "lucide-react";
import { updateClubSettingsAction } from "@/actions/settings";
import { ClubAuditModal } from "@/components/audit/ClubAuditModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";

const OPERATION_TYPE_OPTIONS = [
  { value: "online", label: "Clube Online (App)" },
  { value: "fisica", label: "Casa Física (Presencial)" },
  { value: "hibrida", label: "Híbrida (Online + Física)" },
];

const DEFAULT_PARTNERS = [
  { nome: "Sócio 1", percentual: "50" },
  { nome: "Sócio 2", percentual: "50" },
];

export function ClubSettingsClient({
  initialSettings,
  clubAuditLogs = [],
  auditoriaEnabled = true,
}) {
  const router = useRouter();
  const toast = useToast();
  const [auditModalOpen, setAuditModalOpen] = useState(false);

  const initialPartners =
    Array.isArray(initialSettings?.divisao_socios_json) &&
    initialSettings.divisao_socios_json.length > 0
      ? initialSettings.divisao_socios_json.map((p) => ({
          nome: String(p?.nome ?? ""),
          percentual: String(p?.percentual ?? ""),
        }))
      : DEFAULT_PARTNERS;

  const [formData, setFormData] = useState({
    nome_clube: initialSettings?.nome_clube ?? "",
    tipo_operacao: initialSettings?.tipo_operacao ?? "online",
    id_suprema: initialSettings?.id_suprema ?? "",
    plataforma: initialSettings?.plataforma ?? "",
    chave_pix: initialSettings?.chave_pix ?? "",
    rake_padrao_percent:
      initialSettings?.rake_padrao_percent !== undefined &&
      initialSettings?.rake_padrao_percent !== null
        ? String(Number(initialSettings.rake_padrao_percent))
        : "0",
    cucurucho_padrao:
      initialSettings?.cucurucho_padrao !== undefined &&
      initialSettings?.cucurucho_padrao !== null
        ? String(Number(initialSettings.cucurucho_padrao))
        : "0",
    divisao_socios_definida: Boolean(
      initialSettings?.divisao_socios_definida ?? false
    ),
    divisao_socios_json: initialPartners,
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const partnersTotalPercent = useMemo(() => {
    return formData.divisao_socios_json.reduce((sum, item) => {
      const val = Number(String(item.percentual ?? "").replace(",", "."));
      return sum + (Number.isNaN(val) ? 0 : val);
    }, 0);
  }, [formData.divisao_socios_json]);

  function handleFieldChange(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formError) {
      setFormError(null);
    }
  }

  function handlePartnerChange(index, key, value) {
    setFormData((prev) => {
      const next = prev.divisao_socios_json.map((item, idx) =>
        idx === index ? { ...item, [key]: value } : item
      );
      return { ...prev, divisao_socios_json: next };
    });
    if (fieldErrors.divisao_socios_json) {
      setFieldErrors((prev) => ({ ...prev, divisao_socios_json: undefined }));
    }
    if (formError) {
      setFormError(null);
    }
  }

  function handleAddPartner() {
    setFormData((prev) => ({
      ...prev,
      divisao_socios_json: [
        ...prev.divisao_socios_json,
        { nome: "", percentual: "0" },
      ],
    }));
  }

  function handleRemovePartner(index) {
    setFormData((prev) => ({
      ...prev,
      divisao_socios_json: prev.divisao_socios_json.filter(
        (_, idx) => idx !== index
      ),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const result = await updateClubSettingsAction(formData);

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível salvar as configurações.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        `Configurações de ${formData.nome_clube || "clube"} salvas com sucesso!`
      );
      router.refresh();
    } catch {
      const message = "Erro inesperado ao salvar configurações.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  const sumIsExact100 = Math.abs(partnersTotalPercent - 100) <= 0.01;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Configurações do Clube
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Parâmetros operacionais oficiais, chave Pix de recebimento e
            definição societária.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {auditoriaEnabled && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAuditModalOpen(true)}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Auditoria ({clubAuditLogs.length})</span>
            </Button>
          )}

          <Badge variant="success">
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {formData.id_suprema
                ? `ID ${formData.id_suprema}`
                : formData.tipo_operacao === "fisica"
                  ? "Clube Presencial"
                  : "Configurações"}
            </span>
          </Badge>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-6">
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

        {/* Dados Gerais do Clube */}
        <Card>
          <CardHeader>
            <CardTitle>Dados Gerais e Parâmetros Padrão</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nome do Clube *"
                name="nome_clube"
                required
                value={formData.nome_clube}
                onChange={(event) =>
                  handleFieldChange("nome_clube", event.target.value)
                }
                error={fieldErrors.nome_clube}
                disabled={submitting}
              />

              <Select
                label="Tipo de Operação"
                name="tipo_operacao"
                options={OPERATION_TYPE_OPTIONS}
                value={formData.tipo_operacao}
                onChange={(event) =>
                  handleFieldChange("tipo_operacao", event.target.value)
                }
                disabled={submitting}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Plataforma / Local (opcional)"
                name="plataforma"
                placeholder="Ex.: Suprema ou Clube Físico"
                value={formData.plataforma}
                onChange={(event) =>
                  handleFieldChange("plataforma", event.target.value)
                }
                error={fieldErrors.plataforma}
                disabled={submitting}
              />

              <Input
                label="ID na Plataforma (opcional)"
                name="id_suprema"
                placeholder="Apenas se operar online"
                inputClassName="font-mono"
                value={formData.id_suprema}
                onChange={(event) =>
                  handleFieldChange("id_suprema", event.target.value)
                }
                error={fieldErrors.id_suprema}
                disabled={submitting}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Chave Pix (opcional)"
                name="chave_pix"
                placeholder="Opcional para clubes presenciais"
                inputClassName="font-mono"
                value={formData.chave_pix}
                onChange={(event) =>
                  handleFieldChange("chave_pix", event.target.value)
                }
                error={fieldErrors.chave_pix}
                hint="Exibida automaticamente nas mensagens de cobrança no WhatsApp quando preenchida."
                disabled={submitting}
              />

              <Input
                label="Rake Padrão (%)"
                name="rake_padrao_percent"
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="0"
                inputClassName="money"
                value={formData.rake_padrao_percent}
                onChange={(event) =>
                  handleFieldChange("rake_padrao_percent", event.target.value)
                }
                error={fieldErrors.rake_padrao_percent}
                disabled={submitting}
              />

              <Input
                label="Cucurucho Padrão (R$)"
                name="cucurucho_padrao"
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                inputClassName="money"
                value={formData.cucurucho_padrao}
                onChange={(event) =>
                  handleFieldChange("cucurucho_padrao", event.target.value)
                }
                error={fieldErrors.cucurucho_padrao}
                disabled={submitting}
              />
            </div>
          </CardContent>
        </Card>

        {/* Divisão Societária (Opcional) */}
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              <div>
                <CardTitle>Divisão Societária (Opcional)</CardTitle>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Configure os percentuais quando os sócios definirem o rateio
                  do lucro líquido.
                </p>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={formData.divisao_socios_definida}
                onChange={(event) =>
                  handleFieldChange(
                    "divisao_socios_definida",
                    event.target.checked
                  )
                }
                disabled={submitting}
                className="sr-only"
              />
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                  formData.divisao_socios_definida
                    ? "bg-emerald-500"
                    : "bg-zinc-700"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-zinc-950 transition ${
                    formData.divisao_socios_definida
                      ? "translate-x-6"
                      : "translate-x-1"
                  }`}
                />
              </span>
              <span className="text-xs font-semibold text-zinc-200">
                {formData.divisao_socios_definida ? "Ativada" : "Desativada"}
              </span>
            </label>
          </CardHeader>

          <CardContent className="space-y-4">
            {!formData.divisao_socios_definida ? (
              <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 text-sm text-zinc-300">
                <Info
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500"
                  aria-hidden="true"
                />
                <p>
                  Divisão ainda não definida — o sistema opera com lucro líquido
                  acumulado e controle individual de retiradas.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {fieldErrors.divisao_socios_json && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {fieldErrors.divisao_socios_json}
                  </p>
                )}

                <div className="space-y-3">
                  {formData.divisao_socios_json.map((partner, index) => (
                    <div
                      key={index}
                      className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:flex-row sm:items-end"
                    >
                      <Input
                        label={`Nome do Sócio ${index + 1} *`}
                        placeholder="Ex.: Pedro Henrique"
                        value={partner.nome}
                        onChange={(event) =>
                          handlePartnerChange(index, "nome", event.target.value)
                        }
                        disabled={submitting}
                      />

                      <Input
                        label="Percentual (%) *"
                        type="number"
                        min="0.01"
                        max="100"
                        step="0.01"
                        inputClassName="money font-semibold"
                        className="sm:w-40"
                        value={partner.percentual}
                        onChange={(event) =>
                          handlePartnerChange(
                            index,
                            "percentual",
                            event.target.value
                          )
                        }
                        disabled={submitting}
                      />

                      <Button
                        variant="ghost"
                        size="md"
                        disabled={
                          submitting ||
                          formData.divisao_socios_json.length <= 1
                        }
                        onClick={() => handleRemovePartner(index)}
                        aria-label={`Remover sócio ${index + 1}`}
                        className="h-11 shrink-0 text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={handleAddPartner}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Adicionar Sócio</span>
                  </Button>

                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-zinc-400">Soma dos percentuais:</span>
                    <Badge variant={sumIsExact100 ? "success" : "danger"}>
                      {sumIsExact100 && (
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      )}
                      <span className="money">
                        {partnersTotalPercent.toFixed(2)}%
                      </span>
                    </Badge>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            className="w-full sm:w-auto"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Salvar Configurações</span>
          </Button>
        </div>
      </form>

      <ClubAuditModal
        isOpen={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        logs={clubAuditLogs}
      />
    </div>
  );
}
