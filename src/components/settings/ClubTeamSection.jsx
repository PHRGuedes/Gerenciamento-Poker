"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Mail,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import {
  cancelClubInvitationAction,
  inviteClubManagerAction,
  toggleClubManagerStatusAction,
  unlinkClubManagerAction,
} from "@/actions/team";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";

export function ClubTeamSection({
  clubName,
  managers = [],
  invitations = [],
  currentUserId,
}) {
  const router = useRouter();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [nick, setNick] = useState("");
  const [role, setRole] = useState("gestor");
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const submitLock = useRef(false);

  async function handleInviteSubmit(event) {
    event.preventDefault();
    if (submitLock.current) return;

    if (!email.trim()) {
      setFormError("Informe o e-mail da conta que deseja convidar.");
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setFormError(null);

    try {
      const result = await inviteClubManagerAction({
        email,
        nome,
        nick,
        role,
      });

      if (!result?.ok) {
        const message = result?.error || "Não foi possível enviar o convite.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        result.data?.linked
          ? `${result.data.email} já possui conta e foi vinculado(a) imediatamente a "${clubName}"!`
          : `Convite criado para ${result.data?.email || email}! Assim que a conta for criada com este e-mail, ela entrará direto em "${clubName}".`
      );
      setEmail("");
      setNome("");
      setNick("");
      setRole("gestor");
      router.refresh();
    } catch {
      const message = "Erro inesperado ao convidar gestor.";
      setFormError(message);
      toast.error(message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(profile) {
    setBusyId(`toggle-${profile.id}`);
    try {
      const result = await toggleClubManagerStatusAction(
        profile.id,
        !profile.ativo
      );
      if (!result?.ok) {
        toast.error(result?.error || "Erro ao atualizar status do gestor.");
        return;
      }

      toast.success(
        !profile.ativo
          ? `${profile.nome} reativado(a) no clube.`
          : `${profile.nome} bloqueado(a) temporariamente.`
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnlink(profile) {
    setBusyId(`unlink-${profile.id}`);
    try {
      const result = await unlinkClubManagerAction(profile.id);
      if (!result?.ok) {
        toast.error(result?.error || "Erro ao desvincular gestor.");
        return;
      }

      toast.success(`${profile.nome} foi desvinculado(a) do clube.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelInvitation(invitation) {
    setBusyId(`invite-${invitation.id}`);
    try {
      const result = await cancelClubInvitationAction(invitation.id);
      if (!result?.ok) {
        toast.error(result?.error || "Erro ao cancelar convite.");
        return;
      }

      toast.success(`Convite para ${invitation.email} cancelado.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <CardTitle>Gestores e Convites por E-mail</CardTitle>
          </div>
          <Badge variant="neutral">{managers.length} gestor(es)</Badge>
        </div>
        <p className="text-xs text-zinc-400">
          Convide outros gestores ou sócios usando o e-mail cadastrado por
          eles em Criar conta. Se a conta já existir, o acesso é liberado na
          hora.
        </p>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Lista de gestores do clube */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Equipe vinculada ({managers.length})
          </p>

          {managers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-4 text-center text-xs text-zinc-500">
              Nenhum gestor vinculado diretamente a este clube ainda.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/60">
              {managers.map((m) => {
                const canManage =
                  m.id !== currentUserId && m.is_super_admin !== true;

                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-zinc-100">
                          {m.nome}
                        </span>
                        {m.nick && (
                          <span className="text-zinc-400">({m.nick})</span>
                        )}
                        <Badge variant="neutral">
                          {m.role === "socio_gestor"
                            ? "Sócio Gestor"
                            : "Gestor"}
                        </Badge>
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

                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={busyId === `toggle-${m.id}`}
                          disabled={Boolean(busyId)}
                          onClick={() => handleToggleStatus(m)}
                          className={
                            m.ativo
                              ? "text-amber-400 hover:bg-amber-500/10"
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
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Ativar</span>
                            </>
                          )}
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          loading={busyId === `unlink-${m.id}`}
                          disabled={Boolean(busyId)}
                          onClick={() => handleUnlink(m)}
                          className="text-rose-400 hover:bg-rose-500/10"
                          title="Remover acesso deste gestor ao clube"
                        >
                          <UserMinus
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Remover</span>
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Convites pendentes */}
        {invitations.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Clock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>Convites aguardando criação de conta ({invitations.length})</span>
            </p>

            <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/40">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-zinc-200">
                        {inv.email}
                      </span>
                      <Badge variant="amber">Aguardando cadastro</Badge>
                      <Badge variant="neutral">
                        {inv.role === "socio_gestor"
                          ? "Sócio Gestor"
                          : "Gestor"}
                      </Badge>
                    </div>
                    {inv.nome && (
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {inv.nome} {inv.nick ? `(${inv.nick})` : ""}
                      </p>
                    )}
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    loading={busyId === `invite-${inv.id}`}
                    disabled={Boolean(busyId)}
                    onClick={() => handleCancelInvitation(inv)}
                    className="text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cancelar</span>
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Formulário de novo convite por e-mail */}
        <form
          onSubmit={handleInviteSubmit}
          className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
        >
          <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-200">
            <Mail className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Convidar gestor pelo e-mail</span>
          </p>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300"
            >
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="E-mail da conta cadastrada *"
              type="email"
              required
              placeholder="gestor@exemplo.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFormError(null);
              }}
              disabled={submitting}
            />

            <Select
              label="Cargo no clube"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={submitting}
            >
              <option value="gestor">Gestor</option>
              <option value="socio_gestor">Sócio Gestor</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nome (opcional)"
              placeholder="Usa o nome cadastrado se ficar em branco"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              disabled={submitting}
            />

            <Input
              label="Apelido / Nick (opcional)"
              placeholder="Ex.: Plebeu"
              value={nick}
              onChange={(e) => setNick(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Convidar / Vincular ao Clube</span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
