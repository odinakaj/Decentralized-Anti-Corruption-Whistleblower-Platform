import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, stringUtf8CV, uintCV, buffCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_EVIDENCE_HASH = 101;
const ERR_INVALID_DESCRIPTION = 102;
const ERR_INVALID_ENCRYPTED_DETAILS = 103;
const ERR_INVALID_STATUS = 104;
const ERR_INVALID_TIMESTAMP = 105;
const ERR_REPORT_ALREADY_EXISTS = 106;
const ERR_REPORT_NOT_FOUND = 107;
const ERR_INVALID_PSEUDONYM = 108;
const ERR_AUTHORITY_NOT_VERIFIED = 109;
const ERR_INVALID_REWARD_THRESHOLD = 110;
const ERR_INVALID_VERIFICATION_PERIOD = 111;
const ERR_REPORT_UPDATE_NOT_ALLOWED = 112;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_MAX_REPORTS_EXCEEDED = 114;
const ERR_INVALID_REPORT_TYPE = 115;
const ERR_INVALID_SEVERITY = 116;
const ERR_INVALID_LOCATION = 117;
const ERR_INVALID_CATEGORY = 118;
const ERR_INVALID_ANONYMITY_LEVEL = 119;
const ERR_INVALID_STATUS_TRANSITION = 120;

interface Report {
  whistleblower: string;
  pseudonym: string;
  evidenceHash: Uint8Array;
  description: string;
  encryptedDetails: Uint8Array;
  timestamp: number;
  status: string;
  reportType: string;
  severity: number;
  location: string;
  category: string;
  anonymityLevel: number;
  rewardThreshold: number;
  verificationPeriod: number;
}

interface ReportUpdate {
  updateDescription: string;
  updateStatus: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ReportingContractMock {
  state: {
    nextReportId: number;
    maxReports: number;
    submissionFee: number;
    authorityContract: string | null;
    reports: Map<number, Report>;
    reportUpdates: Map<number, ReportUpdate>;
    reportsByPseudonym: Map<string, number>;
  } = {
    nextReportId: 0,
    maxReports: 10000,
    submissionFee: 500,
    authorityContract: null,
    reports: new Map(),
    reportUpdates: new Map(),
    reportsByPseudonym: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextReportId: 0,
      maxReports: 10000,
      submissionFee: 500,
      authorityContract: null,
      reports: new Map(),
      reportUpdates: new Map(),
      reportsByPseudonym: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  setMaxReports(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: false };
    this.state.maxReports = newMax;
    return { ok: true, value: true };
  }

  submitReport(
    pseudonym: string,
    evidenceHash: Uint8Array,
    description: string,
    encryptedDetails: Uint8Array,
    reportType: string,
    severity: number,
    location: string,
    category: string,
    anonymityLevel: number,
    rewardThreshold: number,
    verificationPeriod: number
  ): Result<number> {
    if (this.state.nextReportId >= this.state.maxReports) return { ok: false, value: ERR_MAX_REPORTS_EXCEEDED };
    if (!pseudonym || pseudonym.length > 64) return { ok: false, value: ERR_INVALID_PSEUDONYM };
    if (evidenceHash.length !== 32) return { ok: false, value: ERR_INVALID_EVIDENCE_HASH };
    if (!description || description.length > 256) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (encryptedDetails.length > 1024) return { ok: false, value: ERR_INVALID_ENCRYPTED_DETAILS };
    if (!["government", "corporate", "ngo"].includes(reportType)) return { ok: false, value: ERR_INVALID_REPORT_TYPE };
    if (severity < 1 || severity > 10) return { ok: false, value: ERR_INVALID_SEVERITY };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["bribery", "fraud", "embezzlement"].includes(category)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (anonymityLevel < 1 || anonymityLevel > 5) return { ok: false, value: ERR_INVALID_ANONYMITY_LEVEL };
    if (rewardThreshold <= 0) return { ok: false, value: ERR_INVALID_REWARD_THRESHOLD };
    if (verificationPeriod <= 0 || verificationPeriod > 365) return { ok: false, value: ERR_INVALID_VERIFICATION_PERIOD };
    if (!this.isVerifiedAuthority(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.state.reportsByPseudonym.has(pseudonym)) return { ok: false, value: ERR_REPORT_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.authorityContract });
    const id = this.state.nextReportId;
    const report: Report = {
      whistleblower: this.caller,
      pseudonym,
      evidenceHash,
      description,
      encryptedDetails,
      timestamp: this.blockHeight,
      status: "pending",
      reportType,
      severity,
      location,
      category,
      anonymityLevel,
      rewardThreshold,
      verificationPeriod,
    };
    this.state.reports.set(id, report);
    this.state.reportsByPseudonym.set(pseudonym, id);
    this.state.nextReportId++;
    return { ok: true, value: id };
  }

  getReport(id: number): Report | null {
    return this.state.reports.get(id) || null;
  }

  updateReport(id: number, updateDescription: string, updateStatus: string): Result<boolean> {
    const report = this.state.reports.get(id);
    if (!report) return { ok: false, value: false };
    if (report.whistleblower !== this.caller) return { ok: false, value: false };
    if (!updateDescription || updateDescription.length > 256) return { ok: false, value: false };
    if (!["pending", "verified", "rejected"].includes(updateStatus)) return { ok: false, value: false };
    if (report.status === updateStatus) return { ok: false, value: false };
    const updated: Report = {
      ...report,
      description: updateDescription,
      status: updateStatus,
      timestamp: this.blockHeight,
    };
    this.state.reports.set(id, updated);
    this.state.reportUpdates.set(id, {
      updateDescription,
      updateStatus,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getReportCount(): Result<number> {
    return { ok: true, value: this.state.nextReportId };
  }

  checkReportExistence(pseudonym: string): Result<boolean> {
    return { ok: true, value: this.state.reportsByPseudonym.has(pseudonym) };
  }
}

describe("ReportingContract", () => {
  let contract: ReportingContractMock;

  beforeEach(() => {
    contract = new ReportingContractMock();
    contract.reset();
  });

  it("submits a report successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "pseudo1",
      evidenceHash,
      "Corruption in govt",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const report = contract.getReport(0);
    expect(report?.pseudonym).toBe("pseudo1");
    expect(report?.description).toBe("Corruption in govt");
    expect(report?.reportType).toBe("government");
    expect(report?.severity).toBe(5);
    expect(report?.location).toBe("CityA");
    expect(report?.category).toBe("bribery");
    expect(report?.anonymityLevel).toBe(3);
    expect(report?.rewardThreshold).toBe(1000);
    expect(report?.verificationPeriod).toBe(90);
    expect(report?.status).toBe("pending");
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate pseudonyms", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo1",
      evidenceHash,
      "Corruption in govt",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    const result = contract.submitReport(
      "pseudo1",
      evidenceHash,
      "Another corruption",
      encryptedDetails,
      "corporate",
      7,
      "CityB",
      "fraud",
      4,
      2000,
      180
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_REPORT_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "pseudo2",
      evidenceHash,
      "Corruption",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects submission without authority contract", () => {
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "pseudo3",
      evidenceHash,
      "Corruption",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid evidence hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(31).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "pseudo4",
      evidenceHash,
      "Corruption",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EVIDENCE_HASH);
  });

  it("rejects invalid description", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "pseudo5",
      evidenceHash,
      "",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION);
  });

  it("rejects invalid report type", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "pseudo6",
      evidenceHash,
      "Corruption",
      encryptedDetails,
      "invalid",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REPORT_TYPE);
  });

  it("updates a report successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo7",
      evidenceHash,
      "Old description",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    const result = contract.updateReport(0, "New description", "verified");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const report = contract.getReport(0);
    expect(report?.description).toBe("New description");
    expect(report?.status).toBe("verified");
    const update = contract.state.reportUpdates.get(0);
    expect(update?.updateDescription).toBe("New description");
    expect(update?.updateStatus).toBe("verified");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent report", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateReport(99, "New desc", "verified");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-whistleblower", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo8",
      evidenceHash,
      "Description",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateReport(0, "New desc", "verified");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects invalid status transition", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo9",
      evidenceHash,
      "Description",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    const result = contract.updateReport(0, "New desc", "pending");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets submission fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(1000);
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo10",
      evidenceHash,
      "Description",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission fee change without authority", () => {
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct report count", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo11",
      evidenceHash,
      "Desc1",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    contract.submitReport(
      "pseudo12",
      evidenceHash,
      "Desc2",
      encryptedDetails,
      "corporate",
      7,
      "CityB",
      "fraud",
      4,
      2000,
      180
    );
    const result = contract.getReportCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks report existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo13",
      evidenceHash,
      "Description",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    const result = contract.checkReportExistence("pseudo13");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkReportExistence("nonexistent");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects report submission with empty pseudonym", () => {
    contract.setAuthorityContract("ST2TEST");
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    const result = contract.submitReport(
      "",
      evidenceHash,
      "Description",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PSEUDONYM);
  });

  it("rejects report submission with max reports exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxReports = 1;
    const evidenceHash = new Uint8Array(32).fill(1);
    const encryptedDetails = new Uint8Array(100).fill(2);
    contract.submitReport(
      "pseudo15",
      evidenceHash,
      "Desc1",
      encryptedDetails,
      "government",
      5,
      "CityA",
      "bribery",
      3,
      1000,
      90
    );
    const result = contract.submitReport(
      "pseudo16",
      evidenceHash,
      "Desc2",
      encryptedDetails,
      "corporate",
      7,
      "CityB",
      "fraud",
      4,
      2000,
      180
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_REPORTS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});