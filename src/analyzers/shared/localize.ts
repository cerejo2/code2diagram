// Evidence notes and diagnostics in Portuguese. The analyzers write them in
// English (the tests, the bench and the logs read them that way); when the
// interface is in Portuguese, the finished model goes through this table.
// Each rule matches one English template; code fragments pass through as
// they are. A test runs every public example and fails on any text that no
// rule matches, so a new English message cannot slip through unnoticed.
import type { DiagramModel } from '../../model/types';

type Rule = [RegExp, string | ((...m: string[]) => string)];

const DECL: Record<string, string> = {
  class: 'classe',
  'abstract class': 'classe abstrata',
  interface: 'interface',
  enum: 'enum',
  record: 'record',
  annotation: 'anotação',
  '@interface': 'anotação',
};

const USE: Record<string, string> = {
  'field type': 'tipo de campo',
  'type argument of a field': 'argumento de tipo de um campo',
  'parameter type': 'tipo de parâmetro',
  'return type': 'tipo de retorno',
  'throws clause': 'cláusula throws',
  'type parameter bound': 'limite de um parâmetro de tipo',
  'local variable type': 'tipo de variável local',
  'object created with new': 'objeto criado com new',
  'static call or constant': 'chamada estática ou constante',
  cast: 'cast',
  instanceof: 'instanceof',
  'type or record pattern': 'padrão de tipo ou de record',
  'class literal': 'literal de classe',
  'method reference': 'referência a método',
  'explicit type argument': 'argumento de tipo explícito',
  extends: 'extends',
  implements: 'implements',
};

const FIELD_RULE: Record<string, string> = {
  'the class creates the object itself and never receives it from outside':
    'a classe cria o objeto e nunca o recebe de fora',
  'the value comes from a parameter of a constructor or setter, or is added from a parameter':
    'o valor vem de um parâmetro de um construtor ou setter, ou é acrescentado a partir de um parâmetro',
  'a field of a project type that the class neither creates nor receives from a constructor or setter':
    'um campo de um tipo do projeto que a classe não cria nem recebe de um construtor ou setter',
};

const ACCESS: Record<string, string> = { reads: 'lê', writes: 'escreve', removes: 'apaga' };
const SQL_KIND: Record<string, string> = {
  function: 'função',
  procedure: 'procedimento',
  trigger: 'trigger',
  index: 'índice',
  sequence: 'sequência',
  type: 'tipo',
  schema: 'esquema',
  database: 'base de dados',
  view: 'vista',
  table: 'tabela',
};

/** Text that is code (or a name) and is the same in every language. */
const CODE = [
  /^#include "[^"]+" → \S+$/,
  /^FK .+\(.+\) → .+$/,
  /^[^;]+ → [^;,]+(, [^;]+ → [^;,]+)*$/, // column mappings: a → t.b, c → t.d
  /^\S+ = null$/,
  /^Optional$/,
  /^new [\p{L}\w$.<>, ]+\(.*\)$/u, // an object created in a factory
  /^[\p{L}\w$]+(\.[\p{L}\w$]+)*: [^;]+$/u, // `name: Type` (C field, Java field)
];

const RULES: Rule[] = [
  // Diagnostics
  [
    /^#include "(.+)" in (.+) is not a file of the project; shown as external$/,
    '#include "$1" em $2 não é um ficheiro do projeto; aparece como externo',
  ],
  [
    /^#include (.+) in (.+) names a macro, which is not expanded$/,
    '#include $1 em $2 usa uma macro, que não é expandida',
  ],
  [
    /^(\d+) #if\/#ifdef block\(s\) in (.+): every branch is analysed and macros are not expanded$/,
    '$1 bloco(s) #if/#ifdef em $2: todos os ramos são analisados e as macros não são expandidas',
  ],
  [/^ambiguous type (\S+) \((.+)\); not linked$/, 'tipo ambíguo $1 ($2); não foi ligado'],
  [
    /^call through the parameter (\S+) in (\S+): the target is not known, so there is no edge$/,
    'chamada através do parâmetro $1 em $2: não se sabe o destino, por isso não há ligação',
  ],
  [
    /^call through the variable (\S+) in (\S+): the target is not known, so there is no edge$/,
    'chamada através da variável $1 em $2: não se sabe o destino, por isso não há ligação',
  ],
  [
    /^call through the global (\S+) in (\S+): the target is not known$/,
    'chamada através da global $1 em $2: não se sabe o destino',
  ],
  [
    /^call through (.+) in (\S+): the target is not known, so there is no edge$/,
    'chamada através de $1 em $2: não se sabe o destino, por isso não há ligação',
  ],
  [
    /^call to (\S+) in (\S+): defined in several files, not linked$/,
    'chamada a $1 em $2: definida em vários ficheiros, não foi ligada',
  ],
  [
    /^flowchart of (.+); the project has (\d+) scripts, pick another with entry \(file name\)$/,
    'fluxograma de $1; o projeto tem $2 scripts, escolhe outro com entry (nome do ficheiro)',
  ],
  [
    /^function (\S+) is defined again in (.+); both bodies are analyzed$/,
    'a função $1 volta a ser definida em $2; os dois corpos são analisados',
  ],
  [
    /^function (\S+) is defined in (.+); using (\S+) \(write entry as file:function\)$/,
    'a função $1 está definida em $2; usa-se $3 (escreve entry como ficheiro:função)',
  ],
  [/^include cycle: (.+)$/, 'ciclo de includes: $1'],
  [/^missing (.+) near "(.*)"$/, 'falta $1 perto de "$2"'],
  [/^syntax error near "(.*)"$/, 'erro de sintaxe perto de "$1"'],
  [
    /^(\S+) is defined more than once in (\S+) \(#if branches\?\): one node$/,
    '$1 está definida mais de uma vez em $2 (ramos #if?): fica um só nó',
  ],
  [/^skipped a statement that starts with "(.*)"$/, 'ignorada uma instrução que começa por "$1"'],
  [/^skipped an unrecognised statement "(.*)"$/, 'ignorada uma instrução desconhecida "$1"'],
  [/^skipped an unrecognised CREATE statement$/, 'ignorado um CREATE desconhecido'],
  [/^skipped temporary table (\S+)$/, 'ignorada a tabela temporária $1'],
  [/^skipped (\w+)(?: (.+))?$/, (_, k, n) => `ignorado: ${SQL_KIND[k] ?? k}${n ? ` ${n}` : ''}`],
  [/^CREATE TABLE without a table name; skipped$/, 'CREATE TABLE sem nome de tabela; ignorado'],
  [
    /^CREATE TABLE (\S+) has no column list \(AS SELECT, LIKE\.\.\.\); skipped$/,
    'CREATE TABLE $1 não tem lista de colunas (AS SELECT, LIKE...); ignorado',
  ],
  [/^CREATE TABLE (\S+) is not closed with "\)"$/, 'CREATE TABLE $1 não fecha com ")"'],
  [/^CREATE VIEW without a view name; skipped$/, 'CREATE VIEW sem nome de vista; ignorado'],
  [/^column (\S+) is declared twice$/, 'a coluna $1 está declarada duas vezes'],
  [
    /^(table|view) (\S+) is created more than once; the last definition wins$/,
    (_, w, n) => `${w === 'view' ? 'a vista' : 'a tabela'} ${n} é criada mais de uma vez; vale a última definição`,
  ],
  [
    /^source path (.+) depends on a variable; guessed (.+)$/,
    'o caminho do source $1 depende de uma variável; assumiu-se $2',
  ],
  [
    /^source path (.+) depends on a variable; not followed$/,
    'o caminho do source $1 depende de uma variável; não foi seguido',
  ],
  [
    /^table (\S+) has no primary key; drawn as an entity$/,
    'a tabela $1 não tem chave primária; desenhada como entidade',
  ],
  [
    /^table (\S+) holds the values of (\S+) \(PK = FK \+ (\S+)\)$/,
    'a tabela $1 guarda os valores de $2 (PK = FK + $3)',
  ],
  [/^ALTER TABLE (\S+): no CREATE TABLE for it$/, 'ALTER TABLE $1: não há CREATE TABLE para ela'],
  [
    /^entry (.+) is neither a function nor a script of the project$/,
    'entry $1 não é uma função nem um script do projeto',
  ],
  [
    /^foreign key (.+) has (\d+) columns but references (\d+)$/,
    'a chave estrangeira $1 tem $2 colunas mas referencia $3',
  ],
  [
    /^foreign key (.+) references (\S+), which is not defined; not drawn$/,
    'a chave estrangeira $1 referencia $2, que não está definida; não foi desenhada',
  ],
  [
    /^foreign key (.+) references (\S+), which has no primary key$/,
    'a chave estrangeira $1 referencia $2, que não tem chave primária',
  ],
  [
    /^foreign key (.+) references (\S+), which is not a column of (\S+)$/,
    'a chave estrangeira $1 referencia $2, que não é uma coluna de $3',
  ],
  [
    /^foreign key (.+) → (\S+) is declared more than once; drawn once$/,
    'a chave estrangeira $1 → $2 está declarada mais de uma vez; desenhada uma só vez',
  ],
  [/^foreign key column (\S+) is not a column of (\S+)$/, 'a coluna de chave estrangeira $1 não é uma coluna de $2'],
  [/^primary key column (\S+) is not a column of (\S+)$/, 'a coluna de chave primária $1 não é uma coluna de $2'],
  [/^internal error in the (\S+) analyzer: (.*)$/, 'erro interno no analisador de $1: $2'],
  [/^(\S+) analyzer does not produce (\S+)$/, 'o analisador de $1 não produz $2'],
  [/^sourced file (.+) is not in the project$/, 'o ficheiro de source $1 não está no projeto'],
  [
    /^type (\S+) is declared twice \(also in (.+)\); the first one is used$/,
    'o tipo $1 está declarado duas vezes (também em $2); usa-se o primeiro',
  ],
  [
    /^(\S+) (\S+) is defined again \(first in (.+)\); the first one is used$/,
    '$1 $2 volta a ser definido (primeiro em $3); usa-se o primeiro',
  ],
  [
    /^(\S+) is defined in (\d+) files \((.+)\); each one is a node named "(.+)"$/,
    '$1 está definida em $2 ficheiros ($3); cada uma é um nó chamado "$4"',
  ],
  [/^could not parse (.+)$/, 'não foi possível ler $1'],
  [/^no C files in the input$/, 'não há ficheiros C na entrada'],
  [/^no Java files in the input$/, 'não há ficheiros Java na entrada'],
  [/^no shell scripts in the input$/, 'não há scripts de shell na entrada'],
  [/^no CREATE TABLE found$/, 'não foi encontrado nenhum CREATE TABLE'],
  [/^no classes, interfaces, enums or records found$/, 'não foram encontradas classes, interfaces, enums nem records'],

  // Evidence notes: Bash
  [/^runs (.+)$/, 'executa $1'],
  [/^calls (\S+) \((.+)\)$/, 'chama $1 ($2)'],
  [/^calls (\S+)$/, 'chama $1'],
  [/^defined in a sourced file \((.+)\)$/, 'definida num ficheiro de source ($1)'],
  [
    /^(\S+) is not defined in the project nor a shell builtin$/,
    '$1 não está definido no projeto nem é um builtin da shell',
  ],
  [/^the file name depends on (.+)$/, 'o nome do ficheiro depende de $1'],
  [
    /^path (.+) depends on a variable; (.+) matches its literal end$/,
    'o caminho $1 depende de uma variável; $2 coincide com o fim literal',
  ],
  [/^defined in (.+)$/, 'definida em $1'],
  [/^merged with the commands before it$/, 'junto com os comandos anteriores'],
  [/^top-level code of the file$/, 'código de topo do ficheiro'],
  [/^(\S+) always ends the script$/, '$1 termina sempre o script'],
  [/^(\S+) (reads|writes|removes) (.+)$/, (_, n, a, p) => `${n} ${ACCESS[a]} ${p}`],

  // Evidence notes: C
  [/^(\S+) is assigned (\S+) \(line (\d+)\)$/, '$1 recebe $2 (linha $3)'],
  [/^(\S+) in (\S+) may also point to other functions$/, '$1 em $2 também pode apontar para outras funções'],
  [/^the global (\S+) is initialised with (\S+)$/, 'a global $1 é inicializada com $2'],
  [/^(\S+) is an array of pointers$/, '$1 é um array de ponteiros'],
  [/^(\S+) is an array of (\S+)$/, '$1 é um array de $2'],
  [/^(\S+) holds an enum value$/, '$1 guarda um valor de enum'],
  [/^(\S+) is a pointer to pointers$/, '$1 é um ponteiro para ponteiros'],
  [/^(\S+) is a pointer$/, '$1 é um ponteiro'],
  [/^(\S+) is indexed \((.+)\), so it points to many$/, '$1 é indexado ($2), por isso aponta para vários'],
  [/^(\S+) holds an? (\S+) by value$/, '$1 guarda um $2 por valor'],
  [/^(\S+) is an operation of (\S+)$/, '$1 é uma operação de $2'],
  [/^(\S+) uses it in its result$/, '$1 usa-o no resultado'],
  [/^(\S+) uses it in its parameters$/, '$1 usa-o nos parâmetros'],
  [/^(\S+) is static in (\S+)$/, '$1 é static em $2'],
  [/^typedef of a pointer to function: (\S+)$/, 'typedef de ponteiro para função: $1'],
  [/^header file$/, 'ficheiro de cabeçalho'],
  [/^source file$/, 'ficheiro de código'],
  [
    /^(static )?function defined in (\S+)( \(entry point\))?$/,
    (_, s, f, main) => `função ${s ? 'static ' : ''}definida em ${f}${main ? ' (ponto de entrada)' : ''}`,
  ],
  [/^((?:typedef )?(?:struct|union|enum)(?: \S+)+?) defined in (\S+)$/, '$1 definido em $2'],
  [/^(.+): declared in (.+), never defined$/, '$1: declarado em $2, nunca definido'],
  [/^(.+): declared in (.+), defined in (\S+)$/, '$1: declarado em $2, definido em $3'],
  [/^called but not defined in the project \((.+)\)$/, 'chamada mas não definida no projeto ($1)'],
  [
    /^(\S+) references (\S+), which is drawn as a relationship \(aggregation\)$/,
    '$1 referencia $2, que aparece como relação (agregação)',
  ],

  // Evidence notes: Java
  [/^(\S+)\.(\S+) and (\S+)\.(\S+) point at each other$/, '$1.$2 e $3.$4 apontam um para o outro'],
  [/^set by the canonical constructor$/, 'atribuído pelo construtor canónico'],
  [/^(\S+) read as a collection by its name$/, '$1 lido como coleção pelo nome'],
  [/^(\S+) of (\S+)$/, '$1 de $2'],
  [/^optional$/, 'opcional'],
  [
    /^(inner|static nested) (class|interface|enum|record) of (\S+)$/,
    (_, how, d, o) => {
      const fem = d === 'class' || d === 'interface';
      const word = how === 'inner' ? (fem ? 'interna' : 'interno') : fem ? 'aninhada estática' : 'aninhado estático';
      return `${DECL[d]} ${word} de ${o}`;
    },
  ],
  [/^(\d+) top-level type\(s\): (.+)$/, '$1 tipo(s) de topo: $2'],
  [
    /^(abstract class|class|interface|enum|record|annotation|@interface) (\S+) in package (\S+)$/,
    (_, d, n, p) => `${DECL[d]} ${n} no pacote ${p}`,
  ],
  [/^(abstract class|class|interface|enum|record|annotation|@interface) (\S+)$/, (_, d, n) => `${DECL[d]} ${n}`],
  [/^(\S+) → (\S+) \((\d+) use\(s\)\)$/, '$1 → $2 ($3 uso(s))'],
  [
    new RegExp(
      `^(${Object.keys(USE)
        .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|')}): (.*)$`,
      's',
    ),
    (_, k, rest) => `${USE[k]}: ${rest}`,
  ],

  // Evidence notes: SQL and Chen
  [/^constraint (.+?): (.+)$/, 'restrição $1: $2'],
  [/^the FK columns are the PK or UNIQUE$/, 'as colunas da FK são a PK ou UNIQUE'],
  [/^table named in FROM or JOIN$/, 'tabela usada em FROM ou JOIN'],
  [/^(\S+)'s PK is also an FK to (\S+)'s PK$/, 'a PK de $1 também é FK para a PK de $2'],
  [/^no primary key$/, 'sem chave primária'],
  [/^the PK has no FK$/, 'a PK não tem FK'],
  [/^the FK is part of the PK of a weak entity$/, 'a FK faz parte da PK de uma entidade fraca'],
  [/^the PK is also an FK to the PK of another table$/, 'a PK também é FK para a PK de outra tabela'],
  [/^the PK is made only of FKs to other tables$/, 'a PK é feita só de FKs para outras tabelas'],
  [/^FK outside the PK, UNIQUE$/, 'FK fora da PK, UNIQUE'],
  [/^FK outside the PK$/, 'FK fora da PK'],
  [/^the PK is an FK plus own columns \(partial key\)$/, 'a PK é uma FK mais colunas próprias (chave parcial)'],

  // Evidence notes: design patterns
  [/^(\S+) is a (\S+) and extends (\S+)$/, '$1 é um $2 e estende $3'],
  [/^(\S+) is a (\S+)$/, '$1 é um $2'],
  [/^(\S+) adds to (\S+)$/, '$1 acrescenta a $2'],
  [/^(\S+) returns (\S+)$/, '$1 devolve $2'],
  [/^creates (.+)$/, 'cria $1'],
  [/^(\d+) methods return this$/, '$1 métodos devolvem this'],
  [/^(.+) copy themselves$/, '$1 copiam-se a si próprios'],
  [/^(.+), with (\d+) implementations$/, '$1, com $2 implementações'],
  [/^(\S+) is abstract and its subclasses use (\S+)$/, '$1 é abstrata e as suas subclasses usam $2'],
  [/^every constructor is private$/, 'todos os construtores são privados'],
  [/^(\S+) calls an inherited (\S+) method$/, '$1 chama um método herdado de $2'],
];

/** Notes whose whole text is code (Bash flowchart steps, Java assignments). */
const CODE_RULES =
  /^(bash\.flow\.(if|elif|for|while|until|case|list|start|select|function)|java\.field\.(creates|from-parameter)|pattern\.(decorator\.(wraps|delegates)|adapter\.(adaptee|translates)|composite\.(children|forwards)|strategy\.(given|calls)|observer\.(list|notify)|builder\.director|prototype\.(copy|registry)|singleton\.(instance|access)|factory\.method))$/;

/** One text in Portuguese, or undefined when no rule knows it. */
export function toPortuguese(text: string, rule?: string): string | undefined {
  if (rule && CODE_RULES.test(rule)) return text;
  for (const [re, out] of RULES) {
    const m = re.exec(text);
    if (m) return typeof out === 'string' ? text.replace(re, out) : out(...(m as unknown as string[]));
  }
  // "code; explanation" (Java fields): translate each part.
  if (text.includes('; ')) {
    const parts = text.split('; ').map((p) => FIELD_RULE[p] ?? toPortuguese(p));
    return parts.every((p) => p !== undefined) ? parts.join('; ') : undefined;
  }
  if (CODE.some((re) => re.test(text))) return text;
  return FIELD_RULE[text];
}

/** The model with its notes and diagnostics in Portuguese; text no rule knows stays in English. */
export function localizeModel(model: DiagramModel): DiagramModel {
  const ev = <T extends { rule: string; note?: string }>(e: T): T =>
    e.note ? { ...e, note: toPortuguese(e.note, e.rule) ?? e.note } : e;
  return {
    ...model,
    nodes: model.nodes.map((n) => (n.evidence ? { ...n, evidence: n.evidence.map(ev) } : n)),
    edges: model.edges.map((e) => ({ ...e, evidence: e.evidence.map(ev) })),
    ...(model.patterns && { patterns: model.patterns.map((p) => ({ ...p, evidence: p.evidence.map(ev) })) }),
    diagnostics: model.diagnostics.map((d) => ({ ...d, message: toPortuguese(d.message) ?? d.message })),
  };
}
