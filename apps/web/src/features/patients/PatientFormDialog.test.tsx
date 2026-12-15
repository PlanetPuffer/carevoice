import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes } from "@/test/render";
import { PatientFormDialog } from "./PatientFormDialog";

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDialog(onCreated = vi.fn()) {
  const view = renderRoutes([
    { path: "/", element: <PatientFormDialog open onOpenChange={() => {}} onCreated={onCreated} /> },
  ]);
  return { ...view, onCreated };
}

async function fillValid(user: ReturnType<typeof renderDialog>["user"]) {
  await user.type(screen.getByLabelText("Full name"), "Ada Lovelace");
  fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "1985-12-10" } });
  await user.selectOptions(screen.getByLabelText("Sex"), "FEMALE");
  await user.type(screen.getByLabelText("Health number"), "FM-482913");
}

describe("PatientFormDialog", () => {
  it("requires a name and a date of birth before saving", async () => {
    const fetch = mockFetch({});
    const { user } = renderDialog();

    await user.click(screen.getByRole("button", { name: "Add patient" }));

    expect(screen.getByText("Enter the patient's name.")).toBeInTheDocument();
    expect(screen.getByText("Enter the date of birth.")).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveAttribute("aria-invalid", "true");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a date of birth in the future", async () => {
    mockFetch({});
    const { user } = renderDialog();

    fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "2999-01-01" } });
    await user.click(screen.getByRole("button", { name: "Add patient" }));

    expect(screen.getByText("The date of birth must be in the past.")).toBeInTheDocument();
  });

  it("shows a duplicate health number next to the field", async () => {
    mockFetch({
      "POST /api/patients": () =>
        problem(409, "Conflict", "You already have a patient with this health number"),
    });
    const { user, onCreated } = renderDialog();

    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Add patient" }));

    const healthNumber = screen.getByLabelText("Health number");
    expect(await screen.findByText("You already have a patient with this health number")).toHaveAttribute(
      "id",
      healthNumber.getAttribute("aria-describedby"),
    );
    expect(healthNumber).toHaveAttribute("aria-invalid", "true");
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("creates the patient", async () => {
    const created = {
      id: 9,
      name: "Ada Lovelace",
      dateOfBirth: "1985-12-10",
      sex: "FEMALE",
      healthNumber: "FM-482913",
      allergies: "",
      notes: "",
    };
    const fetch = mockFetch({ "POST /api/patients": () => json(created, 201) });
    const { user, onCreated } = renderDialog();

    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Add patient" }));

    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      name: "Ada Lovelace",
      dateOfBirth: "1985-12-10",
      sex: "FEMALE",
      healthNumber: "FM-482913",
      allergies: "",
      notes: "",
    });
  });
});
