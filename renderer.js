const statusMap = {
  draft: "Черновик",
  registered: "Зарегистрирован",
  on_approval: "На согласовании",
  approved: "Согласован",
  rejected: "Отклонен",
  archived: "В архиве"
};

const prioMap = {
  urgent: "Срочный",
  high: "Высокий",
  medium: "Обычный",
  low: "Низкий"
};

const dirMap = {
  incoming: "Входящий",
  outgoing: "Исходящий",
  internal: "Внутренний"
};

export function makeTimeTag(isoStr) {
  const t = document.createElement("time");
  t.setAttribute("datetime", isoStr);
  t.textContent = new Date(isoStr).toLocaleDateString("ru-RU");
  return t;
}

export function makeStatusBadge(st) {
  const span = document.createElement("span");
  span.className = `badge st-${st}`;
  span.textContent = statusMap[st] || st;
  return span;
}

export function makePrioBadge(pr) {
  const wrap = document.createElement("span");
  wrap.className = `prio-wrap pr-${pr}`;

  const dot = document.createElement("span");
  dot.className = "prio-dot";
  dot.setAttribute("aria-hidden", "true");

  const txt = document.createElement("span");
  txt.textContent = prioMap[pr] || pr;

  wrap.append(dot, txt);
  return wrap;
}

export function createDocRow(doc) {
  const tr = document.createElement("tr");

  const tdNum = document.createElement("td");
  tdNum.dataset.label = "Рег. №";
  const b = document.createElement("strong");
  b.textContent = doc.regNumber;
  tdNum.appendChild(b);

  const tdTitle = document.createElement("td");
  tdTitle.dataset.label = "Документ";
  const infoBox = document.createElement("div");
  const p = document.createElement("p");
  p.textContent = doc.title;
  const sub = document.createElement("small");
  sub.textContent = `${dirMap[doc.direction]} • ${doc.tags.join(", ")}`;
  infoBox.append(p, sub);
  tdTitle.appendChild(infoBox);

  const tdSt = document.createElement("td");
  tdSt.dataset.label = "Статус";
  tdSt.appendChild(makeStatusBadge(doc.status));

  const tdPr = document.createElement("td");
  tdPr.dataset.label = "Приоритет";
  tdPr.appendChild(makePrioBadge(doc.priority));

  const tdAuthor = document.createElement("td");
  tdAuthor.dataset.label = "Ответственный";
  tdAuthor.textContent = `${doc.author.name} (${doc.author.department})`;

  const tdDate = document.createElement("td");
  tdDate.dataset.label = "Срок";
  tdDate.appendChild(makeTimeTag(doc.deadline));

  const tdBtn = document.createElement("td");
  tdBtn.dataset.label = "Детали";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-sec open-doc-btn";
  btn.dataset.id = doc.id;
  btn.setAttribute("aria-label", `Открыть документ ${doc.regNumber}`);
  btn.textContent = "Открыть";
  tdBtn.appendChild(btn);

  tr.append(tdNum, tdTitle, tdSt, tdPr, tdAuthor, tdDate, tdBtn);
  return tr;
}

export function createDocCard(doc) {
  const card = document.createElement("article");
  card.className = "doc-card";

  const top = document.createElement("header");
  top.className = "card-top";

  const num = document.createElement("span");
  num.className = "card-num";
  num.textContent = `${doc.regNumber} • ${dirMap[doc.direction]}`;
  top.append(num, makeStatusBadge(doc.status));

  const h3 = document.createElement("h3");
  h3.className = "card-title";
  h3.textContent = doc.title;

  const desc = document.createElement("p");
  desc.className = "card-desc";
  desc.textContent = doc.description;

  const tagsUl = document.createElement("ul");
  tagsUl.className = "tags-row";
  doc.tags.forEach((t) => {
    const li = document.createElement("li");
    li.className = "tag-item";
    li.textContent = t;
    tagsUl.appendChild(li);
  });

  const meta = document.createElement("footer");
  meta.className = "card-meta";

  const auth = document.createElement("span");
  auth.textContent = doc.author.name;

  const dateWrap = document.createElement("span");
  dateWrap.textContent = "До ";
  dateWrap.appendChild(makeTimeTag(doc.deadline));

  meta.append(auth, dateWrap, makePrioBadge(doc.priority));

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-sec open-doc-btn";
  btn.dataset.id = doc.id;
  btn.textContent = "Лист согласования";

  card.append(top, h3, desc, tagsUl, meta, btn);
  return card;
}

export function createPartnerCard(item) {
  const card = document.createElement("article");
  card.className = "doc-card";

  const top = document.createElement("header");
  top.className = "card-top";

  const h3 = document.createElement("h3");
  h3.className = "card-title";
  h3.textContent = item.name;

  const op = document.createElement("span");
  op.className = "tag-item";
  op.textContent = item.edoOperator;

  top.append(h3, op);

  const p = document.createElement("p");
  p.className = "card-desc";
  p.textContent = `${item.description} (ИНН: ${item.inn})`;

  const foot = document.createElement("footer");
  foot.className = "card-meta";

  const contact = document.createElement("span");
  contact.textContent = item.contact.person;

  const upd = document.createElement("span");
  upd.textContent = "Сверка: ";
  upd.appendChild(makeTimeTag(item.updatedAt));

  foot.append(contact, upd);
  card.append(top, p, foot);
  return card;
}

export function createModalDetails(doc, stages) {
  const wrap = document.createElement("div");
  wrap.className = "form-col";

  const dl = document.createElement("dl");
  const rows = [
    ["Номер и ID", `${doc.regNumber} (${doc.id})`],
    ["Описание", doc.description],
    ["Ответственный", `${doc.author.name}, ${doc.author.department} (${doc.author.email})`]
  ];

  rows.forEach(([label, val]) => {
    const dt = document.createElement("dt");
    dt.className = "field-lbl";
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = val;
    dl.append(dt, dd);
  });

  const h3 = document.createElement("h3");
  h3.className = "card-title";
  h3.textContent = "Этапы согласования";

  const ul = document.createElement("ul");
  ul.className = "form-col";

  if (!stages.length) {
    const li = document.createElement("li");
    li.textContent = "Маршрут пока пуст.";
    ul.appendChild(li);
  } else {
    stages.forEach((st) => {
      const li = document.createElement("li");
      li.className = "stat-box";

      const head = document.createElement("strong");
      head.textContent = `${st.stageName} — ${st.approver.name} (${st.approver.role})`;

      const comm = document.createElement("p");
      comm.className = "card-desc";
      comm.textContent = st.comment;

      const dt = document.createElement("small");
      dt.textContent = "Дата: ";
      dt.appendChild(makeTimeTag(st.completedAt));

      li.append(head, comm, dt);
      ul.appendChild(li);
    });
  }

  wrap.append(dl, h3, ul);
  return wrap;
}