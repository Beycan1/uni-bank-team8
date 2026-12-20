import "./style.css";
import { ethers } from "ethers";
import artifact from "./UniBank.json";

const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const ABI = artifact.abi;

const app = document.querySelector("#app");

app.innerHTML = `
  <main class="page">
    <header class="topbar">
      <div>
        <p class="eyebrow">Локална демонстрация · Hardhat</p>
        <h1>UniBank</h1>
      </div>
      <button id="connectButton" class="button primary">Свържи MetaMask</button>
    </header>

    <section class="summary">
      <div class="card">
        <span class="label">Свързан акаунт</span>
        <strong id="account">Няма свързан акаунт</strong>
      </div>
      <div class="card">
        <span class="label">Състояние на банката</span>
        <strong id="bankStatus">—</strong>
      </div>
      <div class="card">
        <span class="label">Мрежа</span>
        <strong id="networkStatus">—</strong>
      </div>
      <div class="card">
        <span class="label">Роля</span>
        <strong id="userRole">Няма свързан акаунт</strong>
      </div>
    </section>

    <section id="adminPanel" class="panel admin-panel" hidden>
      <div class="section-heading">
        <div>
          <p class="eyebrow">Управление</p>
          <h2>Настройки на банката</h2>
          <p id="adminRole" class="muted"></p>
        </div>
        <button id="toggleBankButton" class="button secondary" type="button">
          Зареждане…
        </button>
      </div>

      <div class="admin-grid">
        <form id="adminForm">
          <label for="adminAddress">Адрес на нов администратор</label>
          <input id="adminAddress" type="text" placeholder="0x..." required>
          <button class="button primary" type="submit">Добави администратор</button>
        </form>

        <form id="rateForm">
          <label for="rateInput">Лихва в базисни точки за минута</label>
          <input id="rateInput" type="number" min="0" step="1"
            placeholder="Например 100" required>
          <button class="button primary" type="submit">Запази лихвата</button>
        </form>

        <form id="reserveForm">
          <label for="reserveInput">Добави резерви в ETH — само owner</label>
          <input id="reserveInput" type="number" min="0.000001" step="any"
            placeholder="Например 0.01" required>
          <button class="button primary" type="submit">Добави резерви</button>
        </form>

        <form id="authorizeForm">
          <label for="authorizeInput">Адрес на потребител за оторизиране</label>
          <input id="authorizeInput" type="text" placeholder="0x..." required>
          <button class="button primary" type="submit">Оторизирай адрес</button>
        </form>
      </div>
    </section>

    <section class="panel">
      <div class="section-heading">
        <div>
          <p class="eyebrow">Портфейл</p>
          <h2>Моите депозити</h2>
        </div>
        <button id="refreshButton" class="button secondary" disabled>Обнови</button>
      </div>
      <div id="depositList" class="deposit-list">
        <p class="muted">Свържи MetaMask, за да видиш депозитите.</p>
      </div>
    </section>

    <section class="actions">
      <form id="depositForm" class="panel">
        <p class="eyebrow">Нова операция</p>
        <h2>Направи депозит</h2>
        <label for="depositAmount">Сума в ETH</label>
        <input id="depositAmount" type="number" min="0.000001" step="any"
          placeholder="Например 0.01" required>
        <button class="button primary" type="submit" disabled id="depositButton">
          Депозирай
        </button>
      </form>

      <form id="transferForm" class="panel">
        <p class="eyebrow">Нова операция</p>
        <h2>Прехвърли депозит</h2>
        <label for="depositIndex">Индекс на депозита</label>
        <input id="depositIndex" type="number" min="0" step="1"
          placeholder="Например 0" required>
        <label for="recipient">Адрес на оторизирания получател</label>
        <input id="recipient" type="text" placeholder="0x..." required>
        <button class="button primary" type="submit" disabled id="transferButton">
          Прехвърли целия депозит
        </button>
      </form>
    </section>

    <p id="message" class="message">Готов за свързване.</p>
    <p class="footnote">
      Транзакциите използват локалния Hardhat възел. Прехвърля се целият депозит,
      а получателят трябва да е оторизиран от owner.
    </p>
  </main>
`;

let provider;
let signer;
let contract;
let account;
let bankIsActive = false;
let currentUserIsOwner = false;

const connectButton = document.querySelector("#connectButton");
const refreshButton = document.querySelector("#refreshButton");
const depositButton = document.querySelector("#depositButton");
const transferButton = document.querySelector("#transferButton");
const message = document.querySelector("#message");

connectButton.addEventListener("click", connectWallet);
refreshButton.addEventListener("click", loadDashboard);

document.querySelector("#toggleBankButton")
  .addEventListener("click", toggleBank);

document.querySelector("#rateForm")
  .addEventListener("submit", setInterestRate);

document.querySelector("#reserveForm")
  .addEventListener("submit", addReserves);

document.querySelector("#authorizeForm")
  .addEventListener("submit", authorizeUser);

document.querySelector("#adminForm")
  .addEventListener("submit", addAdministrator);

document.querySelector("#depositForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!contract) return;

  try {
    const amount = document.querySelector("#depositAmount").value;
    if (!amount || Number(amount) <= 0) throw new Error("Въведи сума, по-голяма от 0.");

    setMessage("Потвърди депозита в MetaMask…");
    const tx = await contract.deposit({ value: ethers.parseEther(amount) });
    setMessage(`Транзакцията е изпратена: ${tx.hash}`);
    
    const receipt = await tx.wait();

    const depositMade = receipt.logs
      .map((log) => {
        try {
          return contract.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((event) => event?.name === "DepositMade");

    if (depositMade) {
      const depositIndex = depositMade.args[1];
      const amount = ethers.formatEther(depositMade.args[2]);
      const rateBP = depositMade.args[3];

      setMessage(
        `DepositMade: създаден е депозит #${depositIndex}, ` +
        `${amount} ETH при ${rateBP} BP/минута.`
      );
    } else {
      setMessage("Депозитът е потвърден, но събитието не беше намерено.");
    }

    document.querySelector("#depositAmount").value = "";
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
});

document.querySelector("#transferForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!contract) return;

  try {
    const indexText = document.querySelector("#depositIndex").value.trim();
    const recipient = document.querySelector("#recipient").value.trim();

    if (!/^\d+$/.test(indexText)) throw new Error("Въведи валиден индекс.");
    if (!ethers.isAddress(recipient)) throw new Error("Въведи валиден Ethereum адрес.");
    if (recipient.toLowerCase() === ethers.ZeroAddress.toLowerCase()) {
      throw new Error("Нулевият адрес не може да получи депозит.");
    }
    if (recipient.toLowerCase() === account.toLowerCase()) {
      throw new Error("Получателят трябва да е различен от изпращача.");
    }

    const confirmed = window.confirm(
      `Ще прехвърлиш целия депозит #${indexText} към ${recipient}. Продължаваме ли?`
    );
    if (!confirmed) return;

    setMessage("Потвърди прехвърлянето в MetaMask…");
    const tx = await contract.transferDeposit(BigInt(indexText), recipient);
    setMessage(`Транзакцията е изпратена: ${tx.hash}`);

    const receipt = await tx.wait();

    const transferEvent = receipt.logs
      .map((log) => {
        try {
          return contract.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((event) => event?.name === "DepositTransferred");

    if (transferEvent) {
      const from = transferEvent.args[0];
      const to = transferEvent.args[1];
      const fromIndex = transferEvent.args[2];
      const toIndex = transferEvent.args[3];

      setMessage(
        `DepositTransferred: ${shortAddress(from)} прехвърли депозит #${fromIndex} ` +
        `към ${shortAddress(to)} като депозит #${toIndex}.`
      );
    } else {
      setMessage("Прехвърлянето е потвърдено, но събитието не беше намерено.");
    }

    document.querySelector("#depositIndex").value = "";
    document.querySelector("#recipient").value = "";
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
});

async function connectWallet() {
  try {
    if (!window.ethereum) {
      throw new Error("Не е открит MetaMask. Отвори страницата в браузър с MetaMask.");
    }

    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer = await provider.getSigner();
    account = await signer.getAddress();

    const network = await provider.getNetwork();
    contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

    document.querySelector("#account").textContent = shortAddress(account);
    document.querySelector("#networkStatus").textContent =
      `${network.name} · chain ${network.chainId}`;

    connectButton.textContent = "MetaMask е свързан";
    refreshButton.disabled = false;
    depositButton.disabled = false;
    transferButton.disabled = false;

    if (network.chainId !== 1337n) {
      setMessage("MetaMask не е на локалната мрежа с chain ID 1337.", true);
      return;
    }

    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.message, true);
  }
}

async function loadDashboard() {
  if (!contract || !account) return;

  try {
    bankIsActive = await contract.active();
    document.querySelector("#bankStatus").textContent =
      bankIsActive ? "Активна" : "Неактивна";

    const ownerAddress = await contract.owner();
    currentUserIsOwner =
      ownerAddress.toLowerCase() === account.toLowerCase();

    const isAdmin = await contract.admins(account);
    const isAuthorized = await contract.authorizedUsers(account);
    const canManage = currentUserIsOwner || isAdmin;

    const roles = [];
    
    if (currentUserIsOwner) roles.push("Собственик");
    if (isAdmin) roles.push("Администратор");
    if (isAuthorized) roles.push("Оторизиран потребител");

    const adminPanel = document.querySelector("#adminPanel");
    adminPanel.hidden = !canManage;

    document.querySelector("#userRole").textContent =
      roles.length > 0 ? roles.join(" . ") : "Неоторизиран потребител";

    document.querySelector("#adminRole").textContent = currentUserIsOwner
      ? "Свързан си като собственик."
      : isAdmin
        ? "Свързан си като администратор."
        : "";

    document.querySelector("#adminForm").hidden = !currentUserIsOwner;
      
    document.querySelector("#toggleBankButton").hidden = !currentUserIsOwner;
    document.querySelector("#reserveForm").hidden = !currentUserIsOwner;

    document.querySelector("#rateForm").hidden = !canManage;
    document.querySelector("#authorizeForm").hidden = !canManage;

    document.querySelector("#toggleBankButton").textContent =
      bankIsActive ? "Спри банката" : "Активирай банката";

    const count = await contract.getUserDepositsCount(account);
    const list = document.querySelector("#depositList");
    list.replaceChildren();

    if (count === 0n) {
      list.innerHTML = '<p class="muted">Няма записи за този акаунт.</p>';
      return;
    }

    for (let i = 0n; i < count; i++) {
      const [amount, timestamp, rate, lockMinutes, withdrawn] =
        await contract.getDeposit(account, i);

      let interestText = "—";
      if (!withdrawn) {
        try {
          const interest = await contract.previewInterest(account, i);
          interestText = `${ethers.formatEther(interest)} ETH`;
        } catch {
          interestText = "не е налична";
        }
      }

      const item = document.createElement("article");
      item.className = "deposit-card";

      const title = document.createElement("div");
      title.className = "deposit-title";
      title.innerHTML = `<strong>Депозит #${i}</strong>
        <span class="badge ${withdrawn ? "closed" : "open"}">
          ${withdrawn ? "Затворен" : "Активен"}
        </span>`;

      const details = document.createElement("div");
      details.className = "deposit-details";
      details.innerHTML = `
        <span>Главница <strong>${ethers.formatEther(amount)} ETH</strong></span>
        <span>Лихва досега <strong>${interestText}</strong></span>
        <span>Лихва при създаване <strong>${rate} BP/минута</strong></span>
        <span>Създаден <strong>${new Date(Number(timestamp) * 1000).toLocaleString("bg-BG")}</strong></span>
        <span>Срок <strong>${lockMinutes} мин.</strong></span>
      `;

      if (!withdrawn) {
        const maturityTime = Number(timestamp + lockMinutes * 60n);
        const isMature = Math.floor(Date.now() / 1000) >= maturityTime;

        const withdrawButton = document.createElement("button");
        withdrawButton.className = "button primary withdraw-button";
        withdrawButton.disabled = !isMature;
        withdrawButton.textContent = isMature
          ? "Изтегли главница и лихва"
          : "Изтеглянето е достъпно след падежа";

        withdrawButton.addEventListener("click", () => withdrawDeposit(i));
        item.append(title, details, withdrawButton);
      } else {
        item.append(title, details);
      } 

    list.appendChild(item);
    }
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}

function shortAddress(address) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function setMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

async function toggleBank() {
  if (!contract) return;

  try {
    setMessage("Потвърди промяната в MetaMask…");

    // setBankStatus е само за owner според Solidity договора.
    const tx = await contract.setBankStatus(!bankIsActive);
    await tx.wait();

    setMessage(
      !bankIsActive ? "Банката е активирана." : "Банката е спряна."
    );
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}

async function setInterestRate(event) {
  event.preventDefault();
  if (!contract) return;

  try {
    const input = document.querySelector("#rateInput").value.trim();
    if (!/^\d+$/.test(input)) {
      throw new Error("Въведи цяло число базисни точки, например 100.");
    }

    setMessage("Потвърди промяната на лихвата в MetaMask…");
    const tx = await contract.setInterestRatePerMinuteBP(BigInt(input));
    await tx.wait();

    document.querySelector("#rateInput").value = "";
    setMessage("Лихвата е обновена.");
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}

async function addReserves(event) {
  event.preventDefault();
  if (!contract) return;

  try {
    if (!currentUserIsOwner) {
      throw new Error("Само owner може да добавя резерви.");
    }

    const input = document.querySelector("#reserveInput").value.trim();
    if (!input || Number(input) <= 0) {
      throw new Error("Въведи сума, по-голяма от 0 ETH.");
    }

    setMessage("Потвърди добавянето на резерви в MetaMask…");
    const tx = await contract.addReserves({
      value: ethers.parseEther(input)
    });
    await tx.wait();

    document.querySelector("#reserveInput").value = "";
    setMessage("Резервите са добавени.");
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}

async function authorizeUser(event) {
  event.preventDefault();
  if (!contract) return;

  try {
    const address = document.querySelector("#authorizeInput").value.trim();
    if (!ethers.isAddress(address)) {
      throw new Error("Въведи валиден Ethereum адрес.");
    }

    setMessage("Потвърди оторизирането в MetaMask…");
    const tx = await contract.addAuthorizedUser(address);
    await tx.wait();

    document.querySelector("#authorizeInput").value = "";
    setMessage("Адресът е оторизиран.");
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}

async function addAdministrator(event) {
  event.preventDefault();
  if (!contract) return;

  try {
    const address = document.querySelector("#adminAddress").value.trim();

    if (!ethers.isAddress(address)) {
      throw new Error("Въведи валиден Ethereum адрес.");
    }

    setMessage("Потвърди добавянето на администратор в MetaMask…");

    const tx = await contract.addAdmin(address);
    await tx.wait();

    document.querySelector("#adminAddress").value = "";
    setMessage(`Администраторът ${shortAddress(address)} е добавен.`);
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}

async function withdrawDeposit(index) {
  if (!contract) return;

  try {
    const [principal] = await contract.getDeposit(account, index);
    const interest = await contract.previewInterest(account, index);
    const total = principal + interest;

    const confirmed = window.confirm(
      `Ще изтеглиш ${ethers.formatEther(principal)} ETH главница ` +
      `и приблизително ${ethers.formatEther(interest)} ETH лихва. ` +
      `Общо: ${ethers.formatEther(total)} ETH. Продължаваме ли?`
    );

    if (!confirmed) return;

    setMessage("Потвърди тегленето в MetaMask…");
    const tx = await contract.withdrawDeposit(index);
    await tx.wait();

    setMessage("Тегленето е потвърдено.");
    await loadDashboard();
  } catch (error) {
    setMessage(error.shortMessage || error.reason || error.message, true);
  }
}