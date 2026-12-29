import { mockAppRoot } from "@rocket.chat/mock-providers";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import IntegrationsTable from "./IntegrationsTable";

afterEach(() => {
  jest.useRealTimers();
});

test("should send the search text unescaped", async () => {
  jest.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const getIntegrations = jest.fn((_params: { name?: string }) => ({
    integrations: [],
    count: 0,
    offset: 0,
    total: 0,
    items: 0,
  }));

  render(<IntegrationsTable />, {
    wrapper: mockAppRoot()
      .withEndpoint("GET", "/v1/integrations.list", getIntegrations)
      .build(),
  });

  await user.type(screen.getByRole("textbox"), "test.");

  await waitFor(() =>
    expect(getIntegrations).toHaveBeenCalledWith(
      expect.objectContaining({ name: "test." }),
    ),
  );
});
