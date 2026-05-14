import { Tool, CallToolRequest } from "@modelcontextprotocol/sdk/types.js";
import { AccountManager } from "../accounts.js";
import { GmailClient } from "../gmail.js";
import * as fs from "fs";
import * as path from "path";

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
    name: "get_attachment",
    description: "Download an email attachment by ID. Use read_email first to find attachment IDs in the message parts.",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        messageId: {
          type: "string",
          description: "The ID of the email message containing the attachment",
        },
        attachmentId: {
          type: "string",
          description: "The attachment ID (from message part body.attachmentId)",
        },
      },
      required: ["account", "messageId", "attachmentId"],
    },
  },
  {
    name: "save_attachment",
    description: "Save an email attachment directly to a file on disk. The filename is taken from the email unless overridden. Use read_email first to find attachment IDs.",
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description: "Account alias or email to use",
        },
        messageId: {
          type: "string",
          description: "The ID of the email message containing the attachment",
        },
        attachmentId: {
          type: "string",
          description: "The attachment ID (from message part body.attachmentId)",
        },
        directory: {
          type: "string",
          description: "Directory path to save the file (e.g., '~/Downloads')",
        },
        filename: {
          type: "string",
          description: "Optional filename override. If not provided, uses the original filename from the email. Useful for avoiding conflicts.",
        },
      },
      required: ["account", "messageId", "attachmentId", "directory"],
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
        const { account, to, subject, body, cc, bcc } = args as {
          account: string;
          to: string[];
          subject: string;
          body: string;
          cc?: string[];
          bcc?: string[];
        };
        const sendClient = await gmailClient.getClient(account);
        const headers = [
          `To: ${to.join(", ")}`,
          `Subject: ${subject}`,
          `Content-Type: text/plain; charset=utf-8`,
        ];
        if (cc?.length) headers.push(`Cc: ${cc.join(", ")}`);
        if (bcc?.length) headers.push(`Bcc: ${bcc.join(", ")}`);
        const raw = Buffer.from(
          headers.join("\r\n") + "\r\n\r\n" + body
        ).toString("base64url");
        const sendResponse = await sendClient.users.messages.send({
          userId: "me",
          requestBody: { raw },
        });
        return {
          content: [
            { type: "text", text: JSON.stringify({ id: sendResponse.data.id, threadId: sendResponse.data.threadId }, null, 2) },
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

      case "get_attachment": {
        const { account, messageId, attachmentId } = args as {
          account: string;
          messageId: string;
          attachmentId: string;
        };
        const attachClient = await gmailClient.getClient(account);
        const attachResponse = await attachClient.users.messages.attachments.get({
          userId: "me",
          messageId,
          id: attachmentId,
        });
        return {
          content: [
            { type: "text", text: JSON.stringify({ size: attachResponse.data.size, data: attachResponse.data.data }, null, 2) },
          ],
        };
      }

      case "save_attachment": {
        const { account, messageId, attachmentId, directory, filename } = args as {
          account: string;
          messageId: string;
          attachmentId: string;
          directory: string;
          filename?: string;
        };
        const saveClient = await gmailClient.getClient(account);

        // Fetch attachment data first
        const saveAttachResponse = await saveClient.users.messages.attachments.get({
          userId: "me",
          messageId,
          id: attachmentId,
        });
        const buffer = Buffer.from(saveAttachResponse.data.data!, "base64url");

        // Determine filename: use provided or find from message parts by matching size
        let finalFilename = filename;
        if (!finalFilename) {
          const msgResponse = await saveClient.users.messages.get({
            userId: "me",
            id: messageId,
            format: "full",
          });
          const attachSize = saveAttachResponse.data.size;
          const findFilename = (parts: any[]): string | undefined => {
            for (const part of parts) {
              if (part.body?.attachmentId && part.filename && part.body.size === attachSize) {
                return part.filename;
              }
              if (part.parts) {
                const found = findFilename(part.parts);
                if (found) return found;
              }
            }
            return undefined;
          };
          const parts = msgResponse.data.payload?.parts || [];
          finalFilename = findFilename(parts) || `attachment-${Date.now()}`;
        }

        // Decode and save
        const resolvedDir = directory.replace(/^~/, process.env.HOME || "");
        fs.mkdirSync(resolvedDir, { recursive: true });
        const filePath = path.join(resolvedDir, finalFilename);
        fs.writeFileSync(filePath, buffer);

        return {
          content: [
            { type: "text", text: JSON.stringify({ path: filePath, size: buffer.length, filename: finalFilename }, null, 2) },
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
        const modifyClient = await gmailClient.getClient(account);
        const modifyResponse = await modifyClient.users.messages.modify({
          userId: "me",
          id: messageId,
          requestBody: {
            addLabelIds: addLabelIds || [],
            removeLabelIds: removeLabelIds || [],
          },
        });
        return {
          content: [
            { type: "text", text: JSON.stringify({ id: modifyResponse.data.id, labelIds: modifyResponse.data.labelIds }, null, 2) },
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
