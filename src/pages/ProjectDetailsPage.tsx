import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  ListChecks,
  Play,
  Target,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  SUBMISSION_STATUS_LABELS,
  type Project,
  type Submission,
} from '../types/domain';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ProjectDetailsPageProps {
  project: Project;
  existingSubmission?: Submission;
  starting: boolean;
  onBack: () => void;
  onStartProject: (project: Project) => Promise<void>;
  onOpenSubmission: (submissionId: string) => void;
}

export function ProjectDetailsPage({
  project,
  existingSubmission,
  starting,
  onBack,
  onStartProject,
  onOpenSubmission,
}: ProjectDetailsPageProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar para o Hub</span>
      </button>

      {/* Hero Specification Header */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <div className="space-y-3 max-w-3xl">
          <div className="text-xs font-mono text-[#FF5A1F]">
            {project.categoryName} · {DIFFICULTY_LABELS[project.difficulty]} · +{project.xpReward} XP
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {project.title}
          </h1>
          <p className="text-sm text-[#D4D4D8] leading-relaxed">{project.description}</p>

          {project.deadline && (
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#A1A1AA] tabular-nums pt-1">
              <Calendar className="w-3.5 h-3.5 text-[#FF5A1F]" />
              <span>Prazo sugerido: {project.deadline}</span>
            </div>
          )}
        </div>

        <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-2">
          {existingSubmission ? (
            <>
              <button
                type="button"
                onClick={() => onOpenSubmission(existingSubmission.id)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors whitespace-nowrap"
              >
                <span>Abrir minha entrega</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#A1A1AA]">
                Status atual:{' '}
                <strong className="text-white">
                  {SUBMISSION_STATUS_LABELS[existingSubmission.status]}
                </strong>
              </span>
            </>
          ) : (
            <button
              type="button"
              disabled={starting}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              <span>{starting ? 'Iniciando projeto...' : 'Iniciar projeto'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Technologies Strip */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Code2 className="w-4 h-4 text-[#FF5A1F]" />
          <span>Tecnologias sugeridas</span>
        </div>
        <p className="text-sm text-[#D4D4D8]">
          {project.suggestedTechnologies.length > 0
            ? project.suggestedTechnologies.join(' · ')
            : 'Livre escolha técnica conforme os requisitos.'}
        </p>
      </section>

      {/* Main 2-Column Specification Body */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Target className="w-4 h-4 text-[#FF5A1F]" />
            <h2>Objetivos de aprendizagem</h2>
          </div>
          <ul className="space-y-2.5 text-sm text-[#D4D4D8]">
            {project.objectives.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <ListChecks className="w-4 h-4 text-[#FF5A1F]" />
            <h2>Requisitos técnicos</h2>
          </div>
          <ul className="space-y-2.5 text-sm text-[#D4D4D8] list-disc pl-5">
            {project.requirements.map((req, idx) => (
              <li key={idx}>{req}</li>
            ))}
          </ul>
        </section>

        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Play className="w-4 h-4 text-[#FF5A1F]" />
            <h2>Etapas de execução</h2>
          </div>
          <ol className="space-y-3 text-sm text-[#D4D4D8]">
            {project.executionSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="font-mono text-xs text-[#FF5A1F] tabular-nums pt-0.5 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <ClipboardCheck className="w-4 h-4 text-[#FF5A1F]" />
            <h2>Critérios de avaliação</h2>
          </div>
          <ul className="space-y-2.5 text-sm text-[#D4D4D8] list-disc pl-5">
            {project.evaluationCriteria.map((crit, idx) => (
              <li key={idx}>{crit}</li>
            ))}
          </ul>
        </section>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Iniciar desenvolvimento do projeto?"
        description={`Ao iniciar "${project.title}", uma submissão será criada no seu histórico em status "Em andamento" para você vincular seu repositório GitHub, anexar imagem de demonstração e executar o Tech Analyzer.`}
        confirmLabel="Iniciar agora"
        busy={starting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={async () => {
          await onStartProject(project);
          setConfirmOpen(false);
        }}
      />
    </div>
  );
}
