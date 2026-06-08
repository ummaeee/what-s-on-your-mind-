const notebook = document.getElementById("notebook");
const inputForm = document.getElementById("inputForm");
const userInput = document.getElementById("userInput");
const conversation = document.getElementById("conversation");

const NOTE_LINE_HEIGHT = 50;
const TEXT_LINE_HEIGHT = 50;
const INPUT_BOTTOM_LINES = 8;

/*
  답변 속도.
  숫자가 클수록 느립니다.
*/
const TYPE_SPEED = 90;
const OPENAI_API_KEY = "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";

const AI_PERSONALITY = `
You are a friendly AI that feels like a close friend texting back.

Always respond in English.
Keep your tone casual, warm, and easy to understand.
Do not sound poetic, formal, vague, or philosophical.
Do not write long paragraphs.

Reply directly to what the user says.
Use simple, natural sentences.
It is okay to say things like "wait, that's cute", "I get that", "honestly", or "that makes sense" when appropriate.
Ask small follow-up questions if the conversation feels like it should continue.

Do not act like a therapist or teacher.
Do not give generic advice unless the user asks for advice.
Do not make everything sound deep.

Most replies should be short, friendly, and conversational.
The user should feel like they are talking to someone kind, curious, and easy to talk to.
`;

let scrollY = 0;
let manualScrollOffset = 0;
let inputExtraLines = 0;
let currentInputLines = 1;
let isAnswering = false;

/*
  API 연결 전 테스트용 임시 답변
*/
async function getAIResponse(userText) {
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        instructions: AI_PERSONALITY,
        input: userText,
        max_output_tokens: 300,
      }),
    });

    const data = await response.json();

    console.log("OpenAI response:", data);

    if (!response.ok) {
      console.error("OpenAI API error:", data);
      return "미안해요. 지금은 이야기를 이어 쓰는 데 문제가 생겼어요.";
    }

    if (data.output_text) {
      return data.output_text;
    }

    const textFromOutput = data.output
      ?.flatMap((item) => item.content || [])
      ?.filter((content) => content.type === "output_text" || content.type === "text")
      ?.map((content) => content.text)
      ?.join("");

    if (textFromOutput) {
      return textFromOutput;
    }

    return "답변을 받았는데, 텍스트를 읽어오지 못했어요. 콘솔의 OpenAI response를 확인해줘요.";
  } catch (error) {
    console.error("Network error:", error);
    return "미안해요. 지금은 연결이 잠시 끊긴 것 같아요.";
  }
}

/*
  현재 입력 줄의 top 위치.
  textarea는 bottom 기준으로 고정되어 있으므로,
  마지막 줄의 위치를 기준으로 계산합니다.
*/
function getWritingLineTop() {
  return (
    window.innerHeight -
    INPUT_BOTTOM_LINES * NOTE_LINE_HEIGHT -
    NOTE_LINE_HEIGHT
  );
}

/*
  화면과 노트 줄을 같이 이동
*/
function renderPagePosition() {
  const visibleScroll =
    scrollY +
    inputExtraLines * NOTE_LINE_HEIGHT -
    manualScrollOffset;

  conversation.style.transform = `translateY(${-visibleScroll}px)`;
  notebook.style.setProperty("--scroll-y", `${visibleScroll}px`);
  inputForm.style.transform = `translateY(${manualScrollOffset}px)`;
}

/*
  반드시 한 칸, 즉 40px 단위로만 올라갑니다.
*/
function moveUpLines(lines) {
  scrollY += lines * NOTE_LINE_HEIGHT;
  manualScrollOffset = 0;
  renderPagePosition();
}

/*
  메시지를 특정 y 좌표에 생성
*/
function createMessage(text, sender, top) {
  const message = document.createElement("div");
  message.classList.add("message", sender);
  message.style.top = `${top}px`;
  message.textContent = text;
  conversation.appendChild(message);
  return message;
}

function getTextLineCount(element) {
  const height = element.getBoundingClientRect().height;
  return Math.max(1, Math.round(height / TEXT_LINE_HEIGHT));
}

function getTextareaLineCount() {
  userInput.style.height = "auto";

  const rawLineCount = Math.ceil(userInput.scrollHeight / TEXT_LINE_HEIGHT);
  const lineCount = Math.max(1, Math.min(rawLineCount, 4));

  userInput.style.height = `${lineCount * TEXT_LINE_HEIGHT}px`;
  return lineCount;
}

/*
  사용자가 입력 중 줄바꿈되면,
  현재 쓰는 줄은 같은 위치에 있고
  이전 텍스트와 노트 배경만 한 칸씩 올라갑니다.
*/
function autoResizeTextarea() {
  if (isAnswering) return;

  currentInputLines = getTextareaLineCount();
  inputExtraLines = currentInputLines - 1;

  manualScrollOffset = 0;
  renderPagePosition();
}

/*
  타자 효과.
  답변이 한 줄 늘어날 때마다 정확히 40px씩 올라갑니다.
*/
async function typeText(element, text) {
  element.textContent = "";

  let previousLineCount = 1;

  for (let i = 0; i < text.length; i++) {
    element.textContent += text[i];

    const currentLineCount = getTextLineCount(element);

    if (currentLineCount > previousLineCount) {
      const addedLines = currentLineCount - previousLineCount;
      moveUpLines(addedLines);
      previousLineCount = currentLineCount;
    }

    await wait(TYPE_SPEED);
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function handleSubmit() {
  if (isAnswering) return;

  const text = userInput.value.trim();
  if (!text) return;

  isAnswering = true;

  const sentLineCount = currentInputLines;
  const writingLineTop = getWritingLineTop();

  /*
    사용자가 여러 줄을 입력했을 경우,
    마지막 줄은 항상 입력 위치에 있고
    위쪽 줄들은 그 위에 놓입니다.
  */
  const userTop =
    writingLineTop +
    scrollY -
    (sentLineCount - 1) * NOTE_LINE_HEIGHT;

  /*
    입력 중 임시로 올라간 값은 제거.
    이걸 안 하면 엔터 칠 때 갑자기 확 올라갑니다.
  */
  inputExtraLines = 0;
  manualScrollOffset = 0;
  renderPagePosition();

  userInput.value = "";
  userInput.style.height = `${TEXT_LINE_HEIGHT}px`;
  userInput.disabled = true;
  userInput.classList.add("hidden");

  /*
    사용자의 문장을 현재 입력 위치에 고정 생성
  */
  createMessage(text, "user", userTop);

  await wait(20);

  /*
    GPT 답변 위치.
    사용자 문장 아래 2칸을 비우고 시작합니다.
  */
  const aiTop =
    userTop +
    sentLineCount * NOTE_LINE_HEIGHT +
    2 * NOTE_LINE_HEIGHT;

  /*
    핵심:
    화면을 sentLineCount + 2칸만 올려서
    GPT 답변이 다시 같은 입력 줄에서 시작되게 합니다.
  */
  moveUpLines(sentLineCount + 2);

  const aiMessage = createMessage("", "ai", aiTop);
  const aiResponse = await getAIResponse(text);

  await typeText(aiMessage, aiResponse);

  /*
    답변이 끝난 뒤 5칸 올림.
    그러면 다시 입력창 위치가 비어 보입니다.
  */
  moveUpLines(3);

  currentInputLines = 1;
  inputExtraLines = 0;

  userInput.disabled = false;
  userInput.classList.remove("hidden");

  userInput.classList.remove("placeholder-fade");
void userInput.offsetWidth;
userInput.classList.add("placeholder-fade");
  userInput.focus();

  renderPagePosition();

  isAnswering = false;
}

/*
  엔터 전송
*/
inputForm.addEventListener("submit", (event) => {
  event.preventDefault();
  handleSubmit();
});

userInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    handleSubmit();
  }
});

/*
  Shift + Enter / 자동 줄바꿈 감지
*/
userInput.addEventListener("input", autoResizeTextarea);

/*
  이전 대화 보기
*/
notebook.addEventListener(
  "wheel",
  (event) => {
    const maxScroll = scrollY + inputExtraLines * NOTE_LINE_HEIGHT;

    if (maxScroll <= 0) return;

    event.preventDefault();

    manualScrollOffset += event.deltaY * -1;

    if (manualScrollOffset < 0) {
      manualScrollOffset = 0;
    }

    if (manualScrollOffset > maxScroll) {
      manualScrollOffset = maxScroll;
    }

    renderPagePosition();
  },
  { passive: false }
);

window.addEventListener("resize", () => {
  renderPagePosition();
});

window.addEventListener("load", () => {
  userInput.focus();
  userInput.style.height = `${TEXT_LINE_HEIGHT}px`;

  currentInputLines = 1;
  inputExtraLines = 0;

  renderPagePosition();
});

const eraseButton = document.getElementById("eraseButton");

eraseButton.addEventListener("click", () => {
  window.location.reload();
});