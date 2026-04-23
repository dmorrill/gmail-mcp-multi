import { Tool, CallToolRequest } from "@modelcontextprotocol/sdk/types.js";
import { AccountManager } from "../accounts.js";
import { GmailClient } from "../gmail.js";
import fs from "fs";
import path from "path";

function encodeHeader(value: string): string {
  if (/[^\x00-\x7F]/.test(value)) {
    return `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;
  }
  return value;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".csv": "text/csv",
    ".txt": "text/plain",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".zip": "application/zip",
  };
  return map[ext] || "application/octet-stream";
}

export const tools: Tool[] = [
  {
    name: "list_accounts",
    description: "List all configured Gmail accounts and their authentication status",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "authenticate",
    description: "Add or re-authenticate a Gmail account. Opens browser for OAuth flow.",
    inputSchema: {
      type: "object",
      properties: {
        alias: {
          type: "string",
          description: "Friendly name for this account (e.g., 'work', 'personal')",
        },
        email: {
          type: "string",
          description: "Email address for this account (used as login hint)",
        },
      },
      required: ["alias"],
    },
  },
  {
    name: "search_emails",
    description: "Search for emails using Gmail query syntax",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        query: {
          type: "string",
          description: "Gmail search query (e.g., 'in:inbox is:unread')",
        },
        maxResults: {
          type: "number",
          description: "Maximum number of results (default: 10)",
        },
      },
      required: ["account", "query"],
    },
  },
  {
    name: "read_email",
    description: "Get the full content of an email by ID",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        messageId: {
          type: "string",
          description: "The ID of the email message",
        },
      },
      required: ["account", "messageId"],
    },
  },
  {
    name: "send_email",
    description: "Send a new email",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        to: {
          type: "array",
          items: { type: "string" },
          description: "Recipient email addresses",
        },
        subject: {
          type: "string",
          description: "Email subject",
        },
        body: {
          type: "string",
          description: "Email body (plain text)",
        },
        cc: {
          type: "array",
          items: { type: "string" },
          description: "CC recipients",
        },
        bcc: {
          type: "array",
          items: { type: "string" },
          description: "BCC recipients",
        },
        attachments: {
          type: "array",
          items: { type: "string" },
          description: "Absolute file paths to attach (pdf, png, jpg, csv, etc.)",
        },
      },
      required: ["account", "to", "subject", "body"],
    },
  },
  {
    name: "list_labels",
    description: "Get all labels for an account",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
      },
      required: ["account"],
    },
  },
  {
    name: "modify_email",
    description: "Modify email labels (add/remove labels, mark read/unread)",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        messageId: {
          type: "string",
          description: "The ID of the email message",
        },
        addLabelIds: {
          type: "array",
          items: { type: "string" },
          description: "Label IDs to add",
        },
        removeLabelIds: {
          type: "array",
          items: { type: "string" },
          description: "Label IDs to remove",
        },
      },
      required: ["account", "messageId"],
    },
  },
  {
    name: "create_label",
    description: "Create a new Gmail label (folder). Returns the label ID needed for filters.",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        name: {
          type: "string",
          description: "Label name (e.g. 'Mail Delivery Errors')",
        },
      },
      required: ["account", "name"],
    },
  },
  {
    name: "list_filters",
    description: "List all Gmail filters for an account",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
      },
      required: ["account"],
    },
  },
  {
    name: "create_filter",
    description: "Create a Gmail filter that automatically processes matching incoming messages. To mark as read: set removeLabelIds to ['UNREAD']. To archive: set removeLabelIds to ['INBOX']. To move to a label/folder: set addLabelIds to the label ID.",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        criteria: {
          type: "object",
          description: "Matching criteria for the filter",
          properties: {
            from: { type: "string", description: "Sender email address or domain (e.g. 'mailer-daemon@googlemail.com' or '@domain.com')" },
            to: { type: "string", description: "Recipient address" },
            subject: { type: "string", description: "Subject contains this text" },
            query: { type: "string", description: "Gmail search query string" },
            hasAttachment: { type: "boolean", description: "Only match messages with attachments" },
          },
        },
        addLabelIds: {
          type: "array",
          items: { type: "string" },
          description: "Label IDs to add to matching messages (use list_labels to get IDs)",
        },
        removeLabelIds: {
          type: "array",
          items: { type: "string" },
          description: "Label IDs to remove from matching messages. Use 'UNREAD' to mark as read, 'INBOX' to archive.",
        },
      },
      required: ["account", "criteria"],
    },
  },
  {
    name: "delete_filter",
    description: "Delete a Gmail filter by ID",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        filterId: {
          type: "string",
          description: "The filter ID to delete (from list_filters)",
        },
      },
      required: ["account", "filterId"],
    },
  },
];

export async function handleToolCall(
  request: CallToolRequest,
  accountManager: AccountManager,
  gmailClient: GmailClient
): Promise<{ content: Array<{ type: "text"; text: string }> }> {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "list_accounts": {
        const accounts = accountManager.listAccounts();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ accounts }, null, 2),
            },
          ],
        };
      }

      case "authenticate": {
        // TODO: Implement OAuth flow
        return {
          content: [
            {
              type: "text",
              text: "Authentication flow not yet implemented. See issue #3.",
            },
          ],
        };
      }

      case "search_emails": {
        const { account, query, maxResults = 10 } = args as {
          account: string;
          query: string;
          maxResults?: number;
        };
        const client = await gmailClient.getClient(account);
        const response = await client.users.messages.list({
          userId: "me",
          q: query,
          maxResults,
        });

        const messages = response.data.messages || [];
        const results = await Promise.all(
          messages.map(async (msg) => {
            const full = await client.users.messages.get({
              userId: "me",
              id: msg.id!,
              format: "metadata",
              metadataHeaders: ["From", "To", "Subject", "Date"],
            });
            const headers = full.data.payload?.headers || [];
            return {
              id: msg.id,
              subject: headers.find((h) => h.name === "Subject")?.value,
              from: headers.find((h) => h.name === "From")?.value,
              date: headers.find((h) => h.name === "Date")?.value,
            };
          })
        );

        return {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
        };
      }

      case "read_email": {
        const { account, messageId } = args as {
          account: string;
          messageId: string;
        };
        const client = await gmailClient.getClient(account);
        const response = await client.users.messages.get({
          userId: "me",
          id: messageId,
          format: "full",
        });

        return {
          content: [
            { type: "text", text: JSON.stringify(response.data, null, 2) },
          ],
        };
      }

      case "send_email": {
        const { account, to, subject, body, cc, bcc, attachments } = args as {
          account: string;
          to: string[];
          subject: string;
          body: string;
          cc?: string[];
          bcc?: string[];
          attachments?: string[];
        };
        const client = await gmailClient.getClient(account);

        const headers = [
          `To: ${to.join(", ")}`,
          ...(cc && cc.length ? [`Cc: ${cc.join(", ")}`] : []),
          ...(bcc && bcc.length ? [`Bcc: ${bcc.join(", ")}`] : []),
          `Subject: ${encodeHeader(subject)}`,
          "MIME-Version: 1.0",
        ];

        let raw: string;
        if (attachments && attachments.length > 0) {
          const boundary = `boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          const parts: string[] = [
            ...headers,
            `Content-Type: multipart/mixed; boundary="${boundary}"`,
            "",
            `--${boundary}`,
            "Content-Type: text/plain; charset=UTF-8",
            "",
            body,
          ];
          for (const filePath of attachments) {
            const fileName = path.basename(filePath);
            const mimeType = getMimeType(filePath);
            const fileData = fs.readFileSync(filePath).toString("base64");
            parts.push(
              `--${boundary}`,
              `Content-Type: ${mimeType}; name="${fileName}"`,
              "Content-Transfer-Encoding: base64",
              `Content-Disposition: attachment; filename="${fileName}"`,
              "",
              fileData,
            );
          }
          parts.push(`--${boundary}--`);
          raw = parts.join("\r\n");
        } else {
          raw = [
            ...headers,
            "Content-Type: text/plain; charset=UTF-8",
            "",
            body,
          ].join("\r\n");
        }

        const encoded = Buffer.from(raw).toString("base64url");

        const response = await client.users.messages.send({
          userId: "me",
          requestBody: { raw: encoded },
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                { success: true, messageId: response.data.id },
                null,
                2
              ),
            },
          ],
        };
      }

      case "list_labels": {
        const { account } = args as { account: string };
        const client = await gmailClient.getClient(account);
        const response = await client.users.labels.list({ userId: "me" });

        return {
          content: [
            { type: "text", text: JSON.stringify(response.data.labels, null, 2) },
          ],
        };
      }

      case "modify_email": {
        const { account, messageId, addLabelIds, removeLabelIds } = args as {
          account: string;
          messageId: string;
          addLabelIds?: string[];
          removeLabelIds?: string[];
        };
        const client = await gmailClient.getClient(account);
        const response = await client.users.messages.modify({
          userId: "me",
          id: messageId,
          requestBody: {
            addLabelIds: addLabelIds || [],
            removeLabelIds: removeLabelIds || [],
          },
        });

        return {
          content: [
            { type: "text", text: JSON.stringify({ success: true, id: response.data.id, labelIds: response.data.labelIds }, null, 2) },
          ],
        };
      }

      case "create_label": {
        const { account, name: labelName } = args as {
          account: string;
          name: string;
        };
        const client = await gmailClient.getClient(account);
        const response = await client.users.labels.create({
          userId: "me",
          requestBody: {
            name: labelName,
            labelListVisibility: "labelShow",
            messageListVisibility: "show",
          },
        });
        return {
          content: [
            { type: "text", text: JSON.stringify({ id: response.data.id, name: response.data.name }, null, 2) },
          ],
        };
      }

      case "list_filters": {
        const { account } = args as { account: string };
        const client = await gmailClient.getClient(account);
        const response = await client.users.settings.filters.list({ userId: "me" });
        return {
          content: [
            { type: "text", text: JSON.stringify(response.data.filter || [], null, 2) },
          ],
        };
      }

      case "create_filter": {
        const { account, criteria, addLabelIds, removeLabelIds } = args as {
          account: string;
          criteria: {
            from?: string;
            to?: string;
            subject?: string;
            query?: string;
            hasAttachment?: boolean;
          };
          addLabelIds?: string[];
          removeLabelIds?: string[];
        };
        const client = await gmailClient.getClient(account);
        const response = await client.users.settings.filters.create({
          userId: "me",
          requestBody: {
            criteria,
            action: {
              addLabelIds: addLabelIds || [],
              removeLabelIds: removeLabelIds || [],
            },
          },
        });
        return {
          content: [
            { type: "text", text: JSON.stringify(response.data, null, 2) },
          ],
        };
      }

      case "delete_filter": {
        const { account, filterId } = args as { account: string; filterId: string };
        const client = await gmailClient.getClient(account);
        await client.users.settings.filters.delete({ userId: "me", id: filterId });
        return {
          content: [
            { type: "text", text: JSON.stringify({ success: true, deletedFilterId: filterId }, null, 2) },
          ],
        };
      }

      default:
        return {
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
        };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
    };
  }
}
