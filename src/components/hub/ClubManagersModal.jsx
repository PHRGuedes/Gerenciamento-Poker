"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  cancelInvitationByAdminAction,
  inviteOrLinkManagerAction,
  toggleManagerStatusAction,
} from "@/actions/hub";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";

export function ClubManagersModal({
  isOpen,
  onClose,
  club,
  managers = [],
  invitations = [],
  currentUserId,
  onSuccess,
}) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [nick, setNick] = useState("");
  const [role, setRole] = useState("gestor");
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const submitLock = useRef(false);

  if (!club) return null;

  async function handleInviteSubmit(event) {
    event.preventDefault();
    if (submitLock.current) return;

    if (!email.trim()) {
      setFormError("Informe o e-mail do gestor.");
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setFormError(null);

    try {
      const result = await inviteOrLinkManagerAction(club.id, {
        email,
        nome,
        nick,
        role,
      });

      if (!result?.ok) {
        const message =
          result?.error || "Não foi possível vincular o gestor.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        result.data?.linked
          ? `Gestor ${email} vinculado imediatamente a "${club.nome}"!`
          : `Convite registrado para ${email}! Assim que a pessoa criar a conta com este e-mail, ela entrará direto em "${club.nome}".`
      );
      setEmail("");
      setNome("");
      setNick("");
      onSuccess?.();
    } catch {
      toast.error("Erro inesperado ao vincular gestor.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  async function handleToggleManager(profile) {
    setTogglingId(profile.id);
    try {
      const result = await toggleManagerStatusAction(profile.id, !profile.ativo);
      if (!result?.ok) {
        toast.error(result?.error || "Erro ao atualizar gestor.");
        return;
      }
      toast.success(
        !profile.ativo
          ? `Gestor ${profile.nome} reativado.`
          : `Gestor ${profile.nome} bloqueado.`
      );
      onSuccess?.();
    } finally {
      setTogglingId(null);
    }
  }

  async function handleCancelInvitation(inv) {
    setTogglingId(`inv-${inv.id}`);
    try {
      const result = await cancelInvitationByAdminAction(inv.id);
      if (!result?.ok) {
        toast.error(result?.error || "Erro ao cancelar convite.");
        return;
      }
      toast.success(`Convite para ${inv.email} cancelado.`);
      onSuccess?.();
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Gestores — ${club.nome}`}
      description="Gerencie quem pode acessar o painel desta casa."
      size="lg"
      footer={
        <Button variant="secondary" size="md" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div className="space-y-5">
        {/* Gestores ativos / cadastrados */}
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gestores vinculados ({managers.length})</span>
          </p>

          {managers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-4 text-center text-xs text-zinc-500">
              Nenhum gestor ativo vinculado diretamente a esta casa ainda. Você
              ainda pode acessar via Hub como Admin Geral.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/60">
              {managers.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-zinc-100">
                        {m.nome}
                      </span>
                      {m.nick && (
                        <span className="text-zinc-400">({m.nick})</span>
                      )}
                      {m.is_super_admin && (
                        <Badge variant="success">Admin Geral</Badge>
                      )}
                      <Badge variant={m.ativo ? "success" : "danger"}>
                        {m.ativo ? "Ativo" : "Bloqueado"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                      {m.email || m.id}
                    </p>
                  </div>

                  {m.id !== currentUserId && (
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={togglingId === m.id}
                      onClick={() => handleToggleManager(m)}
                      className={
                        m.ativo
                          ? "text-rose-400 hover:bg-rose-500/10"
                          : "text-emerald-400 hover:bg-emerald-500/10"
                      }
                    >
                      {m.ativo ? (
                        <>
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Bloquear</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ativar</span>
                        </>
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pré-autorizações pendentes */}
        {invitations.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Pré-autorizações por e-mail ({invitations.length})
            </p>
            <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/40">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-zinc-200">
                      {inv.nome} {inv.nick ? `(${inv.nick})` : ""}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {inv.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">
                      {inv.role === "socio_gestor" ? "Sócio-Gestor" : "Gestor"}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={togglingId === `inv-${inv.id}`}
                      onClick={() => handleCancelInvitation(inv)}
                      className="text-rose-400 hover:bg-rose-500/10"
                      aria-label={`Cancelar convite de ${inv.email}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Vincular novo gestor */}
        <form
          onSubmit={handleInviteSubmit}
          className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
            <UserPlus className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Vincular / Pré-autorizar Gestor</span>
          </p>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="E-mail de login *"
              type="email"
              required
              placeholder="gestor@casadepoker.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
            />
            <Input
              label="Nome do Gestor (opcional)"
              placeholder="Usa o nome cadastrado se ficar em branco"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nick (opcional)"
              placeholder="Ex.: carlinhos"
              value={nick}
              onChange={(e) => setNick(e.target.value)}
              disabled={submitting}
            />
            <Select
              label="Perfil"
              options={[
                { value: "gestor", label: "Gestor Principal" },
                { value: "socio_gestor", label: "Sócio-Gestor" },
              ]}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={submitting}
            />
          </div>

          <p className="text-[11px] text-zinc-500">
            Se este e-mail já tiver conta criada na plataforma, o vínculo é
            imediato. Caso contrário, o convite fica pendente até o cadastro em
            Criar conta.
          </p>

          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={submitting}
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Salvar Vínculo</span>
          </Button>
        </form>
      </div>
    </Modal>
  );
}
