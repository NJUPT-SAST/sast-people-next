import { fireEvent, render, screen } from "@testing-library/react";

import { CollectionManageActions } from "./collection-manage-actions";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));

jest.mock("@/action/collection", () => ({
  deleteCollectionForm: jest.fn(),
  duplicateCollectionForm: jest.fn(),
  setCollectionFormStatus: jest.fn(),
}));

const renderActions = (overrides: {
  status: string;
  phase: "upcoming" | "open" | "closed";
  deadlinePassed: boolean;
  hasPhoneField?: boolean;
}) =>
  render(
    <CollectionManageActions
      formId={1}
      exportHref="/api/collection/export?formId=1"
      shareToken="token"
      {...overrides}
    />,
  );

describe("CollectionManageActions", () => {
  it("still allows closing an open form after its deadline passed", () => {
    renderActions({ status: "open", phase: "closed", deadlinePassed: true });

    expect(screen.getByRole("button", { name: "结束收集" })).toBeEnabled();
    expect(screen.getByText(/可手动结束收集/)).toBeInTheDocument();
  });

  it("disables reopening once the deadline passed", () => {
    renderActions({ status: "closed", phase: "closed", deadlinePassed: true });

    expect(screen.getByRole("button", { name: "已截止" })).toBeDisabled();
    expect(screen.getByText(/请先编辑收集表延长截止时间/)).toBeInTheDocument();
  });

  it("allows reopening a closed form whose deadline is still in the future", () => {
    renderActions({ status: "closed", phase: "closed", deadlinePassed: false });

    expect(screen.getByRole("button", { name: "恢复收集" })).toBeEnabled();
  });

  it("includes Link phone on export by default when form has no phone field and allows toggling", () => {
    renderActions({ status: "closed", phase: "closed", deadlinePassed: true });

    const checkbox = screen.getByRole("checkbox", {
      name: "导出时附带 SAST Link 手机号",
    });
    expect(checkbox).toBeChecked();
    expect(screen.getByRole("link", { name: "导出数据" })).toHaveAttribute(
      "href",
      "/api/collection/export?formId=1&includePhone=1",
    );

    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("link", { name: "导出数据" })).toHaveAttribute(
      "href",
      "/api/collection/export?formId=1",
    );
  });

  it("defaults Link phone export off when the form already has a phone field", () => {
    renderActions({
      status: "open",
      phase: "open",
      deadlinePassed: false,
      hasPhoneField: true,
    });

    const checkbox = screen.getByRole("checkbox", {
      name: "导出时附带 SAST Link 手机号",
    });
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("link", { name: "导出数据" })).toHaveAttribute(
      "href",
      "/api/collection/export?formId=1",
    );

    fireEvent.click(checkbox);
    expect(screen.getByRole("link", { name: "导出数据" })).toHaveAttribute(
      "href",
      "/api/collection/export?formId=1&includePhone=1",
    );
  });

  it("follows hasPhoneField updates until the user overrides the export phone option", () => {
    const { rerender } = render(
      <CollectionManageActions
        formId={1}
        status="open"
        phase="open"
        deadlinePassed={false}
        exportHref="/api/collection/export?formId=1"
        shareToken="token"
        hasPhoneField={true}
      />,
    );

    const checkbox = screen.getByRole("checkbox", {
      name: "导出时附带 SAST Link 手机号",
    });
    expect(checkbox).not.toBeChecked();

    rerender(
      <CollectionManageActions
        formId={1}
        status="open"
        phase="open"
        deadlinePassed={false}
        exportHref="/api/collection/export?formId=1"
        shareToken="token"
        hasPhoneField={false}
      />,
    );
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();

    rerender(
      <CollectionManageActions
        formId={1}
        status="open"
        phase="open"
        deadlinePassed={false}
        exportHref="/api/collection/export?formId=1"
        shareToken="token"
        hasPhoneField={true}
      />,
    );
    rerender(
      <CollectionManageActions
        formId={1}
        status="open"
        phase="open"
        deadlinePassed={false}
        exportHref="/api/collection/export?formId=1"
        shareToken="token"
        hasPhoneField={false}
      />,
    );
    expect(checkbox).not.toBeChecked();
  });
});