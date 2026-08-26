import { fireEvent, render, screen } from "@testing-library/react-native";
import { SortBar } from "./sort-bar";

/**
 * Every `render` and `fireEvent` is awaited: both are async in RNTL 14, and an un-awaited
 * `render` leaves `screen` unbound, which surfaces as a `notImplemented` throw rather than a
 * failed assertion.
 *
 * The sort chips are the mobile equivalent of the web's `<select>`, so the things worth pinning
 * are the same: the options match the catalogue's, the active one is announced as selected
 * rather than only coloured, and pressing one reports the value the API expects.
 */
describe("SortBar", () => {
  it("offers the catalogue's sorts, curated included, inside a category", async () => {
    await render(<SortBar value="newest" onChange={() => undefined} />);

    expect(screen.getByText("Newest")).toBeTruthy();
    expect(screen.getByText("Title A–Z")).toBeTruthy();
    expect(screen.getByText("Most viewed")).toBeTruthy();
    expect(screen.getByText("Curated")).toBeTruthy();
  });

  it("drops curated where it means nothing, which is everywhere but a category", async () => {
    await render(<SortBar value="newest" onChange={() => undefined} includeCurated={false} />);

    expect(screen.queryByText("Curated")).toBeNull();
  });

  it("marks the active sort as selected, not merely accented", async () => {
    await render(<SortBar value="most_viewed" onChange={() => undefined} />);

    // Colour alone would leave this invisible to a screen reader (CLAUDE.md rule 8).
    const active = screen.getByRole("button", { name: "Most viewed" });
    expect(active.props.accessibilityState).toMatchObject({ selected: true });

    const inactive = screen.getByRole("button", { name: "Newest" });
    expect(inactive.props.accessibilityState).toMatchObject({ selected: false });
  });

  it("reports the enum value the query takes, not the label", async () => {
    const onChange = jest.fn();
    await render(<SortBar value="newest" onChange={onChange} />);

    await fireEvent.press(screen.getByRole("button", { name: "Title A–Z" }));

    expect(onChange).toHaveBeenCalledWith("title_asc");
  });
});
