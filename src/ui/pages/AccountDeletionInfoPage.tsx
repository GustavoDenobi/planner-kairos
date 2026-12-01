import { Link } from 'react-router-dom';
import { ACCOUNT_DELETION_CONFIRMATION_WORD } from '@/domain/identity';
import { ACCOUNT_SUPPORT_EMAIL } from '@/ui/features/identity/account-support';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted">{children}</div>
    </section>
  );
}

/** Página pública com as instruções de exclusão de conta (URL informada na Google Play). */
export function AccountDeletionInfoPage() {
  return (
    <article className="select-text rounded-xl border border-border bg-surface p-6 shadow-sm">
      <header>
        <h1 className="font-brand text-2xl font-bold text-text">Excluir sua conta</h1>
        <p className="mt-2 text-sm text-muted">
          Como apagar sua conta do <strong className="font-medium text-text">Planner Musical</strong>{' '}
          e o que acontece com os seus dados.
        </p>
      </header>

      <div className="mt-6">
        <Section title="Pelo aplicativo ou site">
          <ol className="list-decimal space-y-1 pl-5">
            <li>Entre na sua conta.</li>
            <li>
              Abra <strong className="font-medium text-text">Minha conta</strong>: no celular,
              toque na sua foto (ou iniciais) no topo da tela; no computador, clique no seu nome na
              barra lateral. Na tela de seleção de organização, use o botão “Minha conta”.
            </li>
            <li>
              Na seção <strong className="font-medium text-text">Excluir conta</strong>, toque em{' '}
              <strong className="font-medium text-text">Excluir minha conta</strong>.
            </li>
            <li>
              Digite <strong className="font-medium text-text">{ACCOUNT_DELETION_CONFIRMATION_WORD}</strong>{' '}
              e confirme. A exclusão é imediata e você será desconectado.
            </li>
          </ol>
          <p>
            <Link to="/conta" className="font-medium text-primary hover:underline">
              Ir para Minha conta
            </Link>{' '}
            (pede login).
          </p>
        </Section>

        <Section title="Sem acesso ao aplicativo">
          <p>
            Se não conseguir entrar, envie um e-mail para{' '}
            <a href={`mailto:${ACCOUNT_SUPPORT_EMAIL}`} className="text-primary hover:underline">
              {ACCOUNT_SUPPORT_EMAIL}
            </a>{' '}
            a partir do endereço cadastrado na conta, com o assunto “Excluir conta”. Confirmamos a
            titularidade e concluímos a exclusão em até 30 dias.
          </p>
        </Section>

        <Section title="O que é apagado">
          <ul className="list-disc space-y-1 pl-5">
            <li>Login (e-mail e senha ou vínculo com Google) e perfil (nome e preferências).</li>
            <li>Seus vínculos com organizações e grupos.</li>
            <li>Anotações pessoais em partituras, atalhos de navegação e playlists de leitura.</li>
            <li>Registros de aceite dos termos ligados à conta.</li>
            <li>Dados salvos para uso offline no aparelho em que a exclusão foi feita.</li>
          </ul>
        </Section>

        <Section title="O que é mantido">
          <p>
            Informações que pertencem às organizações — agenda, repertório, tarefas de estudo e o
            cadastro de músico feito pela organização — continuam com cada organização, sem ligação
            com a sua conta. Para apagar esse cadastro de músico, fale com o administrador da
            organização.
          </p>
          <p>
            Se você for o único proprietário de uma organização, a exclusão fica bloqueada até que a
            propriedade seja transferida ou a organização seja encerrada; escreva para{' '}
            <a href={`mailto:${ACCOUNT_SUPPORT_EMAIL}`} className="text-primary hover:underline">
              {ACCOUNT_SUPPORT_EMAIL}
            </a>{' '}
            para isso.
          </p>
        </Section>
      </div>

      <p className="mt-8 text-center text-sm text-muted">
        <Link to="/privacidade" className="text-primary hover:underline">
          Política de Privacidade
        </Link>
        <span className="mx-2 text-border">·</span>
        <Link to="/login" className="text-primary hover:underline">
          Voltar ao login
        </Link>
      </p>
    </article>
  );
}
