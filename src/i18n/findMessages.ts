import ts from "typescript";

// Used by tests only: finds the English error messages a source file can send.

/** Messages are `text` (a `${}` becomes `{{n}}`) and the line they are on. */
export type FoundMessage = { line: number; text: string };

const ERROR_CLASS = /(Error|Err)$/;
/** Helper functions that build an error: fail(status, "…"), fail("…", status), httpError("…", status). */
const ERROR_HELPERS = new Set(["fail", "httpError"]);

const pieces = (node: ts.Node | undefined): string[] => {
  if (!node) return [];
  if (ts.isParenthesizedExpression(node)) return pieces(node.expression);
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    let n = 0;
    return [node.head.text + node.templateSpans.map((span) => `{{${++n}}}` + span.literal.text).join("")];
  }
  if (ts.isConditionalExpression(node)) return [...pieces(node.whenTrue), ...pieces(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) return [...pieces(node.left), ...pieces(node.right)];
    if (op === ts.SyntaxKind.PlusToken) {
      const left = pieces(node.left);
      const right = pieces(node.right);
      // "a" + b + "c": one message with the value as a placeholder.
      if (left.length === 1 && ts.isStringLiteralLike(node.left) && !ts.isStringLiteralLike(node.right)) return [`${left[0]}{{1}}`];
      if (left.length === 1 && right.length === 1) return [left[0] + right[0]];
    }
  }
  return [];
};

// A sentence, not a code ("legacy_token") or a piece of SQL.
const isMessage = (text: string) =>
  /[A-Za-z]{2}/.test(text.replace(/\{\{\d+\}\}/g, "")) && !/^[a-z0-9_-]+$/.test(text) && !/^\s*\w+\.\w+\s*,/.test(text);

export const findMessages = (fileName: string, source: string): FoundMessage[] => {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const lines = source.split("\n");
  const found: FoundMessage[] = [];

  const add = (node: ts.Node, texts: string[]) => {
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line;
    if (lines[line - 1]?.includes("i18n-ignore:") || lines[line]?.includes("i18n-ignore:")) return;
    for (const text of texts) if (isMessage(text)) found.push({ line: line + 1, text });
  };

  const inResponse = (node: ts.Node) => {
    for (let at = node.parent; at; at = at.parent) {
      if (ts.isCallExpression(at) && ts.isPropertyAccessExpression(at.expression) && /^(send|json)$/.test(at.expression.name.text)) return true;
      // express-rate-limit sends `message` as the response body.
      if (ts.isCallExpression(at) && ts.isIdentifier(at.expression) && at.expression.text === "rateLimit") return true;
      if (ts.isFunctionLike(at) || ts.isClassLike(at)) return false;
    }
    return false;
  };

  const visit = (node: ts.Node) => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      if (ERROR_CLASS.test(name) || name === "CustomError") add(node, pieces(node.arguments?.[0]));
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ERROR_HELPERS.has(node.expression.text)) {
      // The message is the first or the second argument; a status gives no text either way.
      add(node, [...pieces(node.arguments[0]), ...pieces(node.arguments[1])]);
    } else if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === "message" && inResponse(node)) {
      add(node, pieces(node.initializer));
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && /^[A-Z][A-Z0-9_]{3,}$/.test(node.name.text) && node.initializer && ts.isStringLiteralLike(node.initializer) && /\s/.test(node.initializer.text.trim())) {
      // A named message: const CHALLENGE_EXPIRED = "Sign-in expired. …"
      add(node, [node.initializer.text]);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

/** Callers whose second argument is a notice: NotificationService.create(id, "…"), notifyRecovery(id, "…"), tell(user, "…"). */
const NOTICE_CALLEES = new Set(["create", "notify", "notifyRecovery", "tell", "tellUser"]);

/**
 * The English notices (in the app or by email) a source file can send. A variable holding one
 * (`const notice = "…"`) is followed to its value, within the same file.
 */
export const findNotices = (fileName: string, source: string): FoundMessage[] => {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const lines = source.split("\n");
  const found: FoundMessage[] = [];
  const declared = new Map<string, ts.Expression>();

  const collect = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && !declared.has(node.name.text)) {
      declared.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, collect);
  };
  collect(file);

  const textsOf = (node: ts.Node | undefined): string[] => {
    if (node && ts.isIdentifier(node)) {
      const value = declared.get(node.text);
      return value && !ts.isIdentifier(value) ? pieces(value) : [];
    }
    return pieces(node);
  };

  const add = (node: ts.Node, texts: string[]) => {
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line;
    if (lines[line - 1]?.includes("i18n-ignore:") || lines[line]?.includes("i18n-ignore:")) return;
    for (const text of texts) if (isMessage(text)) found.push({ line: line + 1, text });
  };

  const calleeName = (call: ts.CallExpression) =>
    ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : "";
  const receiver = (call: ts.CallExpression) =>
    ts.isPropertyAccessExpression(call.expression) ? call.expression.expression.getText(file) : "";

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && NOTICE_CALLEES.has(calleeName(node))) {
      const name = calleeName(node);
      // `create` and `notify` are common names: only NotificationService.create and this.notify.
      const ok = name === "create" ? receiver(node) === "NotificationService" : name === "notify" ? receiver(node) === "this" : true;
      if (ok) add(node, textsOf(node.arguments[1]));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};
