const fs = require("fs");
const vm = require("vm");
const path = require("path");

const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
const sessionStore = new Map();
const sessionStorage = {
  getItem: (k) => (sessionStore.has(k) ? sessionStore.get(k) : null),
  setItem: (k, v) => sessionStore.set(k, String(v)),
  removeItem: (k) => sessionStore.delete(k),
  clear: () => sessionStore.clear(),
};

const ctx = { window: {}, localStorage, sessionStorage, console, Date, Math, Object, Array, String, Number, Boolean, JSON };
ctx.window = ctx;
const srcPath = path.join(__dirname, "..", "src", "services", "authService.js");
vm.runInNewContext(fs.readFileSync(srcPath, "utf8"), ctx);
const A = ctx.CredNexaAuth;

// Step 1: 3 MB PAN rejected, 1.2 MB PDF accepted, wrong type rejected
const tooBig = A.validateDocumentFile({ name: "pan.pdf", type: "application/pdf", size: 3 * 1024 * 1024 });
if (tooBig.ok || !tooBig.error.includes("3.0 MB") || !tooBig.error.includes("2 MB")) {
  throw new Error("Step 1a failed: expected 3.0 MB error");
}
const wrongType = A.validateDocumentFile({ name: "pan.exe", type: "application/octet-stream", size: 1024 });
if (wrongType.ok || !wrongType.error.includes("Only PDF, JPG, or PNG")) {
  throw new Error("Step 1b failed: expected type error");
}
const validPdf = A.validateDocumentFile({ name: "pan.pdf", type: "application/pdf", size: 1.2 * 1024 * 1024 });
if (!validPdf.ok) throw new Error("Step 1c failed: valid 1.2 MB PDF rejected");
console.log("PASS Step 1: File type and 2 MB size validation enforced");

// Step 2: shaa uploads all 4 docs and submits application
const docRecords = {
  PAN: { type: "PAN", label: "PAN", fileName: "shaa_pan.pdf", mimeType: "application/pdf", sizeBytes: 1200000, blobKey: "blob_pan", uploadedAt: "2026-12-21", reviewStatus: "UPLOADED" },
  AADHAAR: { type: "AADHAAR", label: "Identity & Address Proof", fileName: "shaa_aadhaar.jpg", mimeType: "image/jpeg", sizeBytes: 800000, blobKey: "blob_aad", uploadedAt: "2026-12-21", reviewStatus: "UPLOADED" },
  INCOME_PROOF: { type: "INCOME_PROOF", label: "Income Proof", fileName: "shaa_salary.pdf", mimeType: "application/pdf", sizeBytes: 500000, blobKey: "blob_inc", uploadedAt: "2026-12-21", reviewStatus: "UPLOADED" },
  BANK_STATEMENT: { type: "BANK_STATEMENT", label: "Bank Statement", fileName: "shaa_bank.pdf", mimeType: "application/pdf", sizeBytes: 900000, blobKey: "blob_bnk", uploadedAt: "2026-12-21", reviewStatus: "UPLOADED" },
};
const shaaApp = A.submitLoanApplication({
  userId: "usr_shaa",
  fullName: "shaa",
  email: "aslamtestmail1@gmail.com",
  mobile: "+91 ******3210",
  city: "Bengaluru",
  loanType: "Personal Loan",
  amount: 50000,
  tenureMonths: 12,
  purpose: "Personal expenses",
  docRecords,
});
if (!shaaApp.id.startsWith("APP-") || shaaApp.kyc !== "Pending") throw new Error("Step 2 failed");
console.log("PASS Step 2: shaa submitted " + shaaApp.id + " with 4 documents and Pending KYC");

// Step 3: Verify before View blocked; View -> Verify unlocks each document
const verifyBeforeView = A.reviewDocument("app", shaaApp.id, "PAN", "VERIFY");
if (verifyBeforeView.ok) throw new Error("Step 3a failed: Verify allowed before View");

for (const dt of ["PAN", "AADHAAR", "INCOME_PROOF", "BANK_STATEMENT"]) {
  const v = A.reviewDocument("app", shaaApp.id, dt, "VIEW");
  if (!v.ok) throw new Error("View failed for " + dt);
  const vr = A.reviewDocument("app", shaaApp.id, dt, "VERIFY");
  if (!vr.ok) throw new Error("Verify failed for " + dt);
}
const afterDocs = A.getSharedApplications("usr_shaa", "aslamtestmail1@gmail.com")[0];
if (afterDocs.kyc !== "Verified") throw new Error("Step 3b failed: KYC should be Verified");
console.log("PASS Step 3: View-then-Verify enforced; all 4 docs verified -> KYC Verified");

// Step 4: Lender approves -> ActiveLoan CLN-0xx + KYC Verified + Borrower Status Approved
const approved = A.updateApplicationStatus(shaaApp.id, "Approved", {
  sanctionedAmount: 50000,
  sanctionedRate: 12,
  sanctionedTenure: 12,
  docsReviewed: true,
  reason: "All documents verified",
});
if (!approved || !approved.loan || !approved.loan.id.startsWith("CLN-")) throw new Error("Step 4a failed");
const shaaLoans = A.getStoreLoans("usr_shaa", "aslamtestmail1@gmail.com");
if (shaaLoans.length !== 1 || shaaLoans[0].status !== "Active") throw new Error("Step 4b failed");
console.log("PASS Step 4: Approved -> created ActiveLoan " + approved.loan.id + " & updated Borrower status");

// Step 5: Seed user Kumar & CLN-001 preserved
const kumarCust = A.getStoreCustomers().find((c) => c.name === "Kumar");
const cln001 = A.getStoreLoans().find((l) => l.id === "CLN-001");
if (!kumarCust || kumarCust.kyc !== "Verified" || !kumarCust.isSeed || !cln001) {
  throw new Error("Step 5 failed: Seed data altered");
}
console.log("PASS Step 5: Existing seed user Kumar & CLN-001 preserved");

// Step 6: Rejected document reason + borrower re-upload
const rej = A.reviewDocument("app", shaaApp.id, "PAN", "REJECT", "Blurry PAN scan");
if (!rej.ok || rej.kyc !== "Rejected") throw new Error("Step 6a failed");
A.replaceRejectedDocument(shaaApp.id, "PAN", {
  type: "PAN", label: "PAN", fileName: "shaa_pan_clear.pdf", mimeType: "application/pdf",
  sizeBytes: 1100000, blobKey: "blob_pan_2", uploadedAt: "2026-12-21", reviewStatus: "UPLOADED",
});
const reuploadedApp = A.getSharedApplications("usr_shaa", "aslamtestmail1@gmail.com")[0];
if (reuploadedApp.docRecords.PAN.reviewStatus !== "UPLOADED" || reuploadedApp.docRecords.PAN.fileName !== "shaa_pan_clear.pdf") {
  throw new Error("Step 6b failed");
}
console.log("PASS Step 6: Document rejection reason & borrower re-upload verified");

// Step 7: Kumar delete from Loan Applications (with customer cascade), Restore, then Delete from KYC & Delete forever
const kumarDelApp = A.softDeleteApplication("CN-APP-1024", true, "Loan Applications", "CredNexa Lender");
if (!kumarDelApp.ok) throw new Error("Step 7a failed: Kumar delete from Loan Applications failed");
if (A.getSharedApplications().some((a) => a.id === "CN-APP-1024")) throw new Error("Step 7b failed: CN-APP-1024 still in Loan Applications");
if (A.getStoreCustomers().some((c) => c.name === "Kumar")) throw new Error("Step 7c failed: Kumar still in KYC");
if (A.getStoreLoans().some((l) => l.id === "CLN-001")) throw new Error("Step 7d failed: CLN-001 still in Active Loans");

// Verify Trash has Kumar + Days left = 30, then Restore
const trashItems1 = A.getTrashItems();
const kumarTrash = trashItems1.find((t) => t.itemType === "cust" && t.name === "Kumar");
if (!kumarTrash || kumarTrash.daysLeft !== 30) throw new Error("Step 7e failed: Kumar missing from Trash or wrong daysLeft");
const restoredKumar = A.restoreFromTrash("cust", "CUS-101");
if (!restoredKumar.ok) throw new Error("Step 7f failed: Kumar restore failed");
if (!A.getStoreCustomers().some((c) => c.name === "Kumar")) throw new Error("Step 7g failed: Kumar not restored to KYC");
if (!A.getStoreLoans().some((l) => l.id === "CLN-001")) throw new Error("Step 7h failed: CLN-001 not restored to Active Loans");
if (!A.getSharedApplications().some((a) => a.id === "CN-APP-1024")) throw new Error("Step 7i failed: CN-APP-1024 not restored");

// Delete Kumar from KYC (cascade) -> Trash -> Delete forever
const kumarDelKyc = A.deleteCustomerCascade("CUS-101", "KYC Verification", "CredNexa Lender");
if (!kumarDelKyc.ok) throw new Error("Step 7j failed: Kumar cascade delete from KYC failed");
if (A.getStoreCustomers().some((c) => c.name === "Kumar") || A.getStoreLoans().some((l) => l.id === "CLN-001")) {
  throw new Error("Step 7k failed: Kumar or CLN-001 still visible after KYC cascade delete");
}
const permKumar = A.permanentDelete("cust", "CUS-101");
if (!permKumar.ok) throw new Error("Step 7l failed: permanent delete failed");
if (A.getTrashItems().some((t) => t.id === "CUS-101")) throw new Error("Step 7m failed: Kumar still in Trash after permanent delete");
if (A.getStoreCustomers().some((c) => c.name === "Kumar")) throw new Error("Step 7n failed: Kumar respawned after permanent delete");
console.log("PASS Step 7: Kumar cascade delete (Loan Apps & KYC), 30-day Trash restore, and permanent delete verified");

// Step 8: Vijay deactivate/reactivate across all views + Active Loan delete + Borrower Withdrawn by lender
const vijayApp = A.submitLoanApplication({
  userId: "usr_vijay",
  fullName: "Vijay",
  email: "vijaykumar100@gmail.com",
  mobile: "+91 9876543210",
  city: "Mayiladuthurai",
  loanType: "Business Loan",
  amount: 300000,
  tenureMonths: 18,
  purpose: "Business expansion",
  docRecords,
});
for (const dt of ["PAN", "AADHAAR", "INCOME_PROOF", "BANK_STATEMENT"]) {
  A.reviewDocument("app", vijayApp.id, dt, "VIEW");
  A.reviewDocument("app", vijayApp.id, dt, "VERIFY");
}
const vijayApproved = A.updateApplicationStatus(vijayApp.id, "Approved", {
  sanctionedAmount: 300000,
  sanctionedRate: 12,
  sanctionedTenure: 18,
  docsReviewed: true,
  reason: "Verified",
});
const vijayLoanId = vijayApproved.loan.id;
const vijayCust = A.getStoreCustomers().find((c) => c.email === "vijaykumar100@gmail.com");

// Deactivate Vijay -> reflected across customer, application, loan, and isCustomerDeactivated
const deactVijay = A.toggleDeactivateAccount("customer", vijayCust.id);
if (!deactVijay.ok || !deactVijay.deactivated) throw new Error("Step 8a failed: Vijay deactivate failed");
if (!A.isCustomerDeactivated("usr_vijay", "vijaykumar100@gmail.com")) throw new Error("Step 8b failed: isCustomerDeactivated false");
if (!A.getStoreCustomers().find((c) => c.id === vijayCust.id).deactivated) throw new Error("Step 8c failed: customer missing deactivated flag");
if (!A.getSharedApplications().find((a) => a.id === vijayApp.id).deactivated) throw new Error("Step 8c2 failed: app missing deactivated flag");

// Reactivate Vijay
const reactVijay = A.toggleDeactivateAccount("customer", vijayCust.id);
if (!reactVijay.ok || reactVijay.deactivated) throw new Error("Step 8d failed: Vijay reactivate failed");
if (A.isCustomerDeactivated("usr_vijay", "vijaykumar100@gmail.com")) throw new Error("Step 8e failed: still deactivated after reactivate");

// Delete Vijay's Active Loan -> moved to Trash, hidden from Active Loans
const delVijayLoan = A.softDeleteLoan(vijayLoanId, "Active Loans", "CredNexa Lender");
if (!delVijayLoan.ok) throw new Error("Step 8f failed: Active loan delete should succeed");
if (A.getStoreLoans().some((l) => l.id === vijayLoanId)) throw new Error("Step 8g failed: deleted loan still in Active Loans");

// Delete Vijay customer -> Borrower Application Status shows "Withdrawn by lender" without internal notes
A.deleteCustomerCascade(vijayCust.id, "KYC Verification", "CredNexa Lender");
const vijayBorrowerApps = A.getBorrowerApplications("usr_vijay", "vijaykumar100@gmail.com");
if (vijayBorrowerApps.length !== 1 || vijayBorrowerApps[0].stage !== "Withdrawn by lender" || vijayBorrowerApps[0].reviewerNotes) {
  throw new Error("Step 8h failed: Borrower should see Withdrawn by lender without internal notes");
}
// Restore Vijay -> application returns to Approved
A.restoreFromTrash("cust", vijayCust.id);
const vijayRestoredApps = A.getBorrowerApplications("usr_vijay", "vijaykumar100@gmail.com");
if (vijayRestoredApps[0].stage !== "Approved") throw new Error("Step 8i failed: Restored application did not return to Approved");
console.log("PASS Step 8: Vijay deactivate/reactivate, Active loan delete, Borrower Withdrawn by lender & restore verified");

// Step 9: shaa app-only delete keeps shaa in KYC, while Priya & CLN-002 remain untouched
const delShaaAppOnly = A.softDeleteApplication(shaaApp.id, false, "Loan Applications", "CredNexa Lender");
if (!delShaaAppOnly.ok) throw new Error("Step 9a failed: shaa app-only delete failed");
if (!A.getStoreCustomers().some((c) => c.email === "aslamtestmail1@gmail.com")) {
  throw new Error("Step 9b failed: shaa should remain in KYC when deleteCustomerToo=false");
}
const priyaCust = A.getStoreCustomers().find((c) => c.name === "Priya");
const cln002 = A.getStoreLoans().find((l) => l.id === "CLN-002");
if (!priyaCust || priyaCust.status !== "Active" || !cln002 || cln002.status !== "Active") {
  throw new Error("Step 9c failed: Priya or CLN-002 was unexpectedly altered");
}
console.log("PASS Step 9: shaa app-only delete kept shaa in KYC; Priya & CLN-002 untouched");

// Step 10 (Section 10.1): Add Customer Ajith kumar as Offline (Office) -> Customer List, KYC Pending, Loan Apps CN-APP-xxx
const ajithIntake = A.createOfflineCustomerIntake({
  channel: "OFFLINE_OFFICE",
  name: "Ajith kumar",
  mobile: "9890734257",
  email: "ajithkumar123@gmail.com",
  city: "Mumbai",
  dob: "15 Aug 1995",
  employment: "Salaried",
  monthlyIncome: 55000,
  loanType: "Personal Loan",
  amount: 100000,
  tenureMonths: 12,
  purpose: "Medical expenses",
  address: "Andheri West, Mumbai"
});
if (!ajithIntake.ok || ajithIntake.customer.channel !== "OFFLINE_OFFICE" || !ajithIntake.application.id.startsWith("CN-APP-")) {
  throw new Error("Step 10.1a failed: Ajith kumar offline intake failed");
}
if (ajithIntake.customer.kyc !== "Pending") throw new Error("Step 10.1b failed: Ajith KYC should be Pending");
if (!A.getSharedApplications().some((a) => a.id === ajithIntake.application.id && a.channel === "OFFLINE_OFFICE")) {
  throw new Error("Step 10.1c failed: Ajith application missing from Loan Applications");
}
console.log("PASS Section 10.1: Ajith kumar added as Offline (Office), " + ajithIntake.application.id + " created");

// Step 10.2: Duplicate check on Ajith's mobile
const dupCheck = A.createOfflineCustomerIntake({
  channel: "OFFLINE_OFFICE",
  name: "Ajith Clone",
  mobile: "9890734257",
  email: "other@example.com",
  city: "Mumbai",
  loanType: "Personal Loan",
  amount: 50000,
  tenureMonths: 12
});
if (dupCheck.ok || !dupCheck.duplicate || dupCheck.existingCustomer.id !== ajithIntake.customer.id) {
  throw new Error("Step 10.2 failed: duplicate mobile was not blocked");
}
console.log("PASS Section 10.2: Duplicate mobile detected and blocked");

// Step 10.3: PAN hard-copy scan -> Verify blocked until View AND originalSeenInOffice ticked
const panUp = A.uploadOfflineDocument("app", ajithIntake.application.id, "PAN", {
  source: "HARD_COPY_SCANNED",
  fileName: "ajith_pan.pdf",
  mimeType: "application/pdf",
  sizeBytes: 450000,
  blobKey: "blob_ajith_pan",
  receivedAt: "2026-12-21",
  originalSeenInOffice: false
});
if (!panUp.ok) throw new Error("Step 10.3a failed: PAN hard-copy upload failed");
if (A.reviewDocument("app", ajithIntake.application.id, "PAN", "VERIFY").ok) {
  throw new Error("Step 10.3b failed: Verify allowed before View");
}
A.reviewDocument("app", ajithIntake.application.id, "PAN", "VIEW");
if (A.reviewDocument("app", ajithIntake.application.id, "PAN", "VERIFY").ok) {
  throw new Error("Step 10.3c failed: Verify allowed before originalSeenInOffice");
}
A.setDocumentOriginalSeen("app", ajithIntake.application.id, "PAN", true);
const panVer = A.reviewDocument("app", ajithIntake.application.id, "PAN", "VERIFY", "", "CredNexa Lender");
if (!panVer.ok) throw new Error("Step 10.3d failed: PAN Verify failed after View + originalSeen");
console.log("PASS Section 10.3: Hard-copy PAN gated by View + originalSeenInOffice");

// Step 10.4: Identity Proof as email attachment -> View-then-Verify
const aadUp = A.uploadOfflineDocument("app", ajithIntake.application.id, "AADHAAR", {
  source: "EMAIL_ATTACHMENT",
  fileName: "ajith_aadhaar.png",
  mimeType: "image/png",
  sizeBytes: 320000,
  blobKey: "blob_ajith_aad",
  receivedAt: "2026-12-21",
  receivedFrom: "ajithkumar123@gmail.com",
  emailSubject: "Aadhaar attachment"
});
if (!aadUp.ok) throw new Error("Step 10.4a failed: Email attachment upload failed");
if (A.reviewDocument("app", ajithIntake.application.id, "AADHAAR", "VERIFY").ok) {
  throw new Error("Step 10.4b failed: Email attachment Verify allowed before View");
}
A.reviewDocument("app", ajithIntake.application.id, "AADHAAR", "VIEW");
if (!A.reviewDocument("app", ajithIntake.application.id, "AADHAAR", "VERIFY", "", "CredNexa Lender").ok) {
  throw new Error("Step 10.4c failed: Email attachment Verify failed after View");
}
console.log("PASS Section 10.4: Email attachment Identity Proof View-then-Verify verified");

// Step 10.5: 3 MB file rejected before storage
const tooBigOff = A.validateDocumentFile({ name: "large_stmt.pdf", type: "application/pdf", size: 3 * 1024 * 1024 });
if (tooBigOff.ok || !tooBigOff.error.includes("2 MB")) throw new Error("Step 10.5 failed: 3 MB file not rejected");
console.log("PASS Section 10.5: 3 MB file rejected with size error");

// Step 10.6 & 10.7: Verify remaining 2 docs -> KYC Verified -> Approve -> Active Loan with OFFLINE_OFFICE channel
const blockedApprove = A.updateApplicationStatus(ajithIntake.application.id, "Approved", { sanctionedAmount: 100000 });
if (blockedApprove.ok !== false) throw new Error("Step 10.6a failed: Approve allowed before all 4 docs verified");

for (const dt of ["INCOME_PROOF", "BANK_STATEMENT"]) {
  A.uploadOfflineDocument("app", ajithIntake.application.id, dt, {
    source: "HARD_COPY_SCANNED",
    fileName: "ajith_" + dt.toLowerCase() + ".pdf",
    mimeType: "application/pdf",
    sizeBytes: 250000,
    blobKey: "blob_ajith_" + dt,
    receivedAt: "2026-12-21",
    originalSeenInOffice: true
  });
  A.reviewDocument("app", ajithIntake.application.id, dt, "VIEW");
  A.reviewDocument("app", ajithIntake.application.id, dt, "VERIFY", "", "CredNexa Lender");
}
const ajithCustAfter = A.getStoreCustomers().find((c) => c.id === ajithIntake.customer.id);
if (ajithCustAfter.kyc !== "Verified") throw new Error("Step 10.6b failed: Ajith KYC did not become Verified");

const ajithApproved = A.updateApplicationStatus(ajithIntake.application.id, "Approved", {
  sanctionedAmount: 100000,
  sanctionedRate: 12,
  sanctionedTenure: 12,
  reason: "All offline docs verified"
});
if (!ajithApproved || !ajithApproved.loan || ajithApproved.loan.channel !== "OFFLINE_OFFICE") {
  throw new Error("Step 10.7 failed: Ajith Active Loan missing OFFLINE_OFFICE channel");
}
console.log("PASS Section 10.6 & 10.7: All 4 docs verified -> Approved -> Active Loan " + ajithApproved.loan.id + " (Offline)");

// Step 10.8 & 10.9: Vijay & shaa Online channel + Seed records unchanged
const vijayCustNow = A.getStoreCustomers().find((c) => c.email === "vijaykumar100@gmail.com");
const shaaCustNow = A.getStoreCustomers().find((c) => c.email === "aslamtestmail1@gmail.com");
if (vijayCustNow.channel !== "ONLINE" || shaaCustNow.channel !== "ONLINE") {
  throw new Error("Step 10.8 failed: Vijay or shaa missing ONLINE channel");
}
if (A.getStoreLoans().find((l) => l.id === "CLN-002").channel !== "ONLINE") {
  throw new Error("Step 10.9 failed: Seed loan CLN-002 altered");
}
console.log("PASS Section 10.8 & 10.9: Vijay/shaa Online channel & seed records verified");

// Step 10.10: Delete Ajith from KYC -> removed everywhere -> Trash -> Restore
const delAjith = A.deleteCustomerCascade(ajithIntake.customer.id, "KYC Verification", "CredNexa Lender");
if (!delAjith.ok) throw new Error("Step 10.10a failed");
if (A.getStoreCustomers().some((c) => c.id === ajithIntake.customer.id) ||
    A.getSharedApplications().some((a) => a.id === ajithIntake.application.id) ||
    A.getStoreLoans().some((l) => l.id === ajithApproved.loan.id)) {
  throw new Error("Step 10.10b failed: Ajith still visible after cascade delete");
}
if (!A.getTrashItems().some((t) => t.itemType === "cust" && t.id === ajithIntake.customer.id)) {
  throw new Error("Step 10.10c failed: Ajith missing from Trash");
}
A.restoreFromTrash("cust", ajithIntake.customer.id);
const restoredAjith = A.getStoreCustomers().find((c) => c.id === ajithIntake.customer.id);
if (!restoredAjith || !restoredAjith.docRecords.PAN.blobKey ||
    !A.getStoreLoans().some((l) => l.id === ajithApproved.loan.id)) {
  throw new Error("Step 10.10d failed: Ajith documents or loan not restored");
}
console.log("PASS Section 10.10: Ajith cascade delete, Trash, and full document/loan restore verified");

// Section 11.1 & 11.2: Ravi CLN-003 Trash -> removed from Overdue, Agents, Overview -> Restore -> returns with agent & DPD
const delRaviLoan = A.softDeleteLoan("CLN-003", "Active Loans", "CredNexa Lender");
if (!delRaviLoan.ok) throw new Error("Step 11.1a failed");
if (A.selectOverdueLoans().some((l) => l.id === "CLN-003")) throw new Error("Step 11.1b failed: CLN-003 still in Overdue");
if (A.selectOverviewMetrics().overdueCount !== A.selectOverdueLoans().length) {
  throw new Error("Step 11.1c failed: Overview overdueCount !== Overdue Payments length");
}
const ag1AfterRaviDel = A.selectAllAgents().find((a) => a.id === "AGT-01");
if (ag1AfterRaviDel.assignedLoanIds.includes("CLN-003")) throw new Error("Step 11.1d failed: AGT-01 still assigned CLN-003");

A.restoreFromTrash("loan", "CLN-003");
const raviRestored = A.selectOverdueLoans().find((l) => l.id === "CLN-003");
if (!raviRestored || raviRestored.assignedAgentId !== "AGT-01" || raviRestored.daysPastDue <= 0) {
  throw new Error("Step 11.2 failed: CLN-003 not restored with agent and DPD");
}
console.log("PASS Section 11.1 & 11.2: Ravi CLN-003 Trash & Restore synced across Overdue, Agents, and Overview");

// Section 11.3: Priya REQ-02 Part Prepayment Approved -> Pending drops, outstanding reduced, borrower sees Approved
const pendingBeforePriya = A.selectPendingRepaymentRequests().length;
const req02Res = A.decideRepaymentRequest("REQ-02", "Approved", {
  recalcMode: "emi",
  reason: "Part prepayment accepted",
  decidedBy: "CredNexa Lender"
});
if (!req02Res.ok || req02Res.loan.outstanding !== 160000) {
  throw new Error("Step 11.3a failed: CLN-002 outstanding should be 160000");
}
if (A.selectPendingRepaymentRequests().length !== pendingBeforePriya - 1) {
  throw new Error("Step 11.3b failed: Pending count did not drop by 1");
}
const priyaReqs = A.getBorrowerRepaymentRequests("priya@example.in", "priya@example.in");
if (priyaReqs[0].status !== "Approved" || priyaReqs[0].lenderDecisionReason !== "Part prepayment accepted") {
  throw new Error("Step 11.3c failed: Borrower did not see Approved with reason");
}
console.log("PASS Section 11.3: Priya REQ-02 Approved -> outstanding ₹1,60,000 & borrower updated");

// Section 11.4 & 11.5: Borrower creates EMI Reschedule on CLN-005 (shaa's loan) -> appears in Pending -> Borrower cancels -> leaves Pending
const shaaLoanActive = A.selectActiveLoans().find((l) => l.status === "Active" && l.id !== "CLN-002");
const pendingBeforeShaa = A.selectPendingRepaymentRequests().length;
const shaaReq = A.createRepaymentRequest({
  loanId: shaaLoanActive.id,
  borrowerId: shaaLoanActive.userId || shaaLoanActive.email,
  customer: shaaLoanActive.customer,
  email: shaaLoanActive.email,
  requestType: "EMI Reschedule",
  requestedDate: "2027-02-15",
  reason: "Salary credit shifted"
});
if (!shaaReq.ok || A.selectPendingRepaymentRequests().length !== pendingBeforeShaa + 1) {
  throw new Error("Step 11.4 failed: new borrower request not reflected in Pending");
}
A.cancelRepaymentRequest(shaaReq.request.id, shaaLoanActive.userId || shaaLoanActive.email, shaaLoanActive.email);
if (A.selectPendingRepaymentRequests().length !== pendingBeforeShaa) {
  throw new Error("Step 11.5 failed: cancelled request still in Pending");
}
console.log("PASS Section 11.4 & 11.5: Borrower request creation & cancellation synced with Pending list");

// Section 11.6: Reject without reason blocked
const shaaReq2 = A.createRepaymentRequest({
  loanId: shaaLoanActive.id,
  borrowerId: shaaLoanActive.userId || shaaLoanActive.email,
  customer: shaaLoanActive.customer,
  email: shaaLoanActive.email,
  requestType: "EMI Reschedule",
  requestedDate: "2027-02-20",
  reason: "Need 5 days"
});
const badReject = A.decideRepaymentRequest(shaaReq2.request.id, "Rejected", { reason: "" });
if (badReject.ok) throw new Error("Step 11.6 failed: Reject allowed without reason");
console.log("PASS Section 11.6: Reject without reason blocked");

// Section 11.7 & 11.8: Escalate Follow-up on CLN-003 -> assigned to AGT-02 -> Delete AGT-02 blocked with loan list
const esc = A.escalateOverdueLoan("CLN-003", "AGT-02");
if (!esc.ok || esc.loan.assignedAgentId !== "AGT-02") throw new Error("Step 11.7 failed");
const ag2Del = A.deleteCollectionAgent("AGT-02");
if (ag2Del.ok || !ag2Del.blocked || !ag2Del.assignedLoans.some((x) => x.includes("CLN-003"))) {
  throw new Error("Step 11.8 failed: agent with assigned overdue loan should be blocked from delete");
}
console.log("PASS Section 11.7 & 11.8: Escalate Follow-up & Agent delete block verified");

// Section 11.9 & 11.10: Every Overview metric matches selector row counts without refresh
const ovFinal = A.selectOverviewMetrics();
if (ovFinal.overdueCount !== A.selectOverdueLoans().length ||
    ovFinal.pendingRequestsCount !== A.selectPendingRepaymentRequests().length ||
    ovFinal.activeAgentsCount !== A.selectActiveAgents().length ||
    ovFinal.cashFlowNext7Days !== A.selectCashFlowNext7Days()) {
  throw new Error("Step 11.9 failed: Overview metrics out of sync with selectors");
}
console.log("PASS Section 11.9 & 11.10: Overview metrics match page selectors 1:1");

// Borrower Portal Profile, Masking, Validation, Preferences, Closure & Route Verification
if (A.maskEmail("vijaykumar100@gmail.com") !== "v***@gmail.com") throw new Error("Mask email failed");
if (A.maskMobile("+91 9876544321") !== "+91 ******4321") throw new Error("Mask mobile failed");
if (A.maskAccountNumber("123456789012") !== "********9012") throw new Error("Mask account failed");

const profSave = A.saveBorrowerProfile("usr_vijay", "vijaykumar100@gmail.com", {
  name: "Vijay",
  email: "vijaykumar100@gmail.com",
  mobile: "+91 9876543210",
  city: "Chennai",
  state: "Tamil Nadu",
  pinCode: "600001"
});
if (!profSave.ok || A.getBorrowerProfile("usr_vijay", "vijaykumar100@gmail.com").city !== "Chennai") {
  throw new Error("Borrower profile save/persistence failed");
}

if (!A.verifyBorrowerMobileOtp("usr_vijay", "vijaykumar100@gmail.com", "123456").ok ||
    !A.getBorrowerProfile("usr_vijay", "vijaykumar100@gmail.com").mobileVerified) {
  throw new Error("Mobile OTP verification failed");
}

const bankRes = A.saveBorrowerBankAccount("usr_vijay", "vijaykumar100@gmail.com", {
  holderName: "Vijay",
  bankName: "HDFC Bank",
  accountNumber: "50100234564321",
  ifsc: "HDFC0001234"
});
if (!bankRes.ok || bankRes.profile.bankAccount.maskedNumber !== "********4321") {
  throw new Error("Bank account masking failed");
}

A.saveBorrowerPreferences("usr_vijay", "vijaykumar100@gmail.com", { smsNotifications: true });
if (!A.getBorrowerProfile("usr_vijay", "vijaykumar100@gmail.com").preferences.smsNotifications) {
  throw new Error("SMS preference toggle failed");
}

const closureBlocked = A.requestBorrowerAccountClosure("priya@example.in", "priya@example.in");
if (closureBlocked.ok || !closureBlocked.blocked || !closureBlocked.loans.length) {
  throw new Error("Account closure should be blocked while active loan exists");
}

// Verify all 13 borrower sidebar routes + overview buttons exist in borrower-dashboard.html
const bHtml = fs.readFileSync(path.join(__dirname, "..", "borrower-dashboard.html"), "utf8");
const requiredViews = [
  "view-overview", "view-apply", "view-loans", "view-status", "view-emi",
  "view-calendar", "view-pay", "view-history", "view-documents",
  "view-repayment-change", "view-complaint", "view-assistant", "view-profile"
];
requiredViews.forEach((vid) => {
  if (!bHtml.includes('id="' + vid + '"')) throw new Error("Missing borrower view: " + vid);
});
console.log("PASS Section 8 (Borrower): Masking, Profile edit, Mobile OTP, Bank link, SMS toggle, Closure block, and all 13 routes verified");

// Collection Agent Management & Independent Dashboard Route Verification
const newAg = A.createManagedAgent({
  name: "Karthik Nair",
  email: "karthik.agent@crednexa.demo",
  mobile: "+91 9876501234",
  password: "AgentPass@2027",
  confirmPassword: "AgentPass@2027",
  area: "South (Chennai)",
  lender: "Crescent Lending",
  status: "Active"
});
if (!newAg.ok || !newAg.agent.id.startsWith("AGT-") || newAg.agent.role !== "collection_agent") {
  throw new Error("Create managed agent failed");
}
// Ensure plaintext password is NOT stored in localStorage
if (localStorage.getItem("crednexa_managed_agents_v1").includes("AgentPass@2027")) {
  throw new Error("Plaintext password leaked into localStorage");
}
// Duplicate email blocked
if (A.createManagedAgent({
  name: "Dup",
  email: "KARTHIK.AGENT@CREDNEXA.DEMO",
  mobile: "+91 9876509999",
  password: "AgentPass@2027",
  confirmPassword: "AgentPass@2027",
  area: "North"
}).ok) {
  throw new Error("Duplicate agent email should be blocked");
}
// Assign customers, lender, edit, reset password, login redirect
A.assignCustomersToAgent(newAg.agent.id, ["CUS-102"]);
A.assignLenderToAgent(newAg.agent.id, "Northstar Finance");
A.updateManagedAgent(newAg.agent.id, { area: "South (Chennai / Madurai)" });
A.resetManagedAgentPassword(newAg.agent.id, "NewAgent@2027", "NewAgent@2027");

const agLogin = A.login("karthik.agent@crednexa.demo", "NewAgent@2027");
if (!agLogin.ok || agLogin.session.role !== "collection_agent" || agLogin.redirectTo !== "agent-dashboard.html") {
  throw new Error("Collection agent login redirect failed: " + JSON.stringify(agLogin));
}
const agDash = A.getAgentDashboardData(newAg.agent.id);
if (!agDash.agent || agDash.agent.area !== "South (Chennai / Madurai)" || agDash.assignedCustomers.length !== 1) {
  throw new Error("Agent dashboard dynamic data failed");
}
// Deactivate blocks login
A.toggleManagedAgentStatus(newAg.agent.id);
if (A.login("karthik.agent@crednexa.demo", "NewAgent@2027").ok) {
  throw new Error("Deactivated agent should not be able to log in");
}
console.log("PASS Collection Agent: Super Admin management, /collection-agent/dashboard route, non-plaintext verifier, and dynamic data verified");
