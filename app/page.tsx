"use client";

import { useState, useEffect, useCallback } from "react";
import { useCopilotAction } from "@copilotkit/react-core";
import { TasksList } from "@/components/TasksList";
import { TasksProvider } from "@/lib/hooks/use-tasks";
import { CopilotPopup } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";
import { useCopilotMessagesContext } from "@copilotkit/react-core";
import { ActionExecutionMessage, ResultMessage, TextMessage } from "@copilotkit/runtime-client-gql";
import { v4 as uuidv4 } from 'uuid'; // For generating unique IDs

function generateUniqueThreadId() {
  return uuidv4();
}

export default function Home() {
  const [currentThreadId, setCurrentThreadId] = useState<string>("");
  const [isClient, setIsClient] = useState(false);
  const { messages, setMessages } = useCopilotMessagesContext();
  const [backgroundColor, setBackgroundColor] = useState("white");
  
  // Handle client-side hydration
  useEffect(() => {
    setIsClient(true);
    const savedId = localStorage.getItem("lastActiveCopilotThreadId");
    const idToUse = savedId || generateUniqueThreadId();
    setCurrentThreadId(idToUse);

  // Load messages right after setting the thread ID
    const storedMessagesJSON = localStorage.getItem(`copilotkit-messages-${idToUse}`);
    if (storedMessagesJSON) {
      try {
        const parsedMessages = JSON.parse(storedMessagesJSON).map((message: any) => {
          // Re-instantiate messages as before
          if (message.type === "TextMessage") {
            return new TextMessage({ id: message.id, role: message.role, content: message.content, createdAt: message.createdAt });
          } else if (message.type === "ActionExecutionMessage") {
            return new ActionExecutionMessage({ id: message.id, name: message.name, scope: message.scope, arguments: message.arguments, createdAt: message.createdAt });
          } else if (message.type === "ResultMessage") {
            return new ResultMessage({ id: message.id, actionExecutionId: message.actionExecutionId, actionName: message.actionName, result: message.result, createdAt: message.createdAt });
          } else {
            throw new Error(`Unknown message type: ${message.type}`);
          }
        });
        setMessages(parsedMessages);
        } catch (error) {
            console.error('Error parsing stored messages on initial load:', error);
            setMessages([]);
          }
        } else {
          setMessages([]);
        }
      }, [setMessages]); // setMessages is a stable function provided by the context


  // Save the currentThreadId to localStorage whenever it changes
  useEffect(() => {
    if (isClient && currentThreadId) {
      localStorage.setItem("lastActiveCopilotThreadId", currentThreadId);
    }
  }, [currentThreadId, isClient]);
 
  // save to local storage when messages change
  useEffect(() => {
    if (isClient && currentThreadId && messages !== undefined) {
      localStorage.setItem(`copilotkit-messages-${currentThreadId}`, JSON.stringify(messages));
      console.log(`Saved ${messages.length} messages for thread: ${currentThreadId}`);
    }
  }, [messages, currentThreadId, isClient]);
 
  
  // UI elements to switch threads
  const [availableThreads, setAvailableThreads] = useState<string[]>([]);

  // Effect to load all unique thread IDs available in local storage for a simple list
  useEffect(() => {
    const allKeys = Object.keys(localStorage);
    const threadKeys = allKeys.filter(key => key.startsWith("copilotkit-messages-"));
    const ids = threadKeys.map(key => key.replace("copilotkit-messages-", ""));
    setAvailableThreads(ids);
  }, [currentThreadId]); // Re-run if currentThreadId changes (e.g., a new one is created)

  const startNewThread = useCallback(() => {
    if (!isClient) return;
    
    // Save current messages before switching
    if (currentThreadId && messages.length > 0) {
      localStorage.setItem(`copilotkit-messages-${currentThreadId}`, JSON.stringify(messages));
      localStorage.setItem("lastActiveCopilotThreadId", currentThreadId);
    }
    
    const newId = generateUniqueThreadId();
    setCurrentThreadId(newId);
    
    // Immediately clear messages for new thread
    setMessages([]);
  }, [currentThreadId, messages, isClient, setMessages]);

  return (
    <div style={{ backgroundColor, minHeight: "100vh", padding: "2rem" }}>
      <p>Current Thread ID: {isClient ? currentThreadId : "Loading..."}</p>
      {/* Add a button to start a new thread */}
      <button onClick={startNewThread}>
        Start New Thread
      </button>
      <TasksProvider>
        <TasksList />
      </TasksProvider>
      {isClient && currentThreadId && (
        <CopilotPopup 
          key={currentThreadId} // Forces complete remount on thread change
          instructions="You are assisting the user with their todo list. Help them manage tasks and change the background color when requested."
          labels={{
            title: "Todo Assistant",
            initial: "Hi! I can help you manage your todos and customize your experience.",
          }}
        />
      )}
      <ActionRegister setBackgroundColor={setBackgroundColor} />
    </div>
  );
}


function ActionRegister({
  setBackgroundColor,
}: {
  setBackgroundColor: (color: string) => void;
}) {
  useCopilotAction({
    name: "changeBackgroundColor",
    description: "Change the background color of the page",
    parameters: [
      {
        name: "color",
        type: "string",
        description: "The color to change the background to",
        required: true,
      },
    ],
    renderAndWaitForResponse: ({ args, respond }) => {
      const { color } = args;
      const [messages, setMessages] = useState<string[]>([]);
      const [canConfirm, setCanConfirm] = useState(false);
    
      useEffect(() => {
        // Stage 1: checking availability
        setMessages([`Please wait, let me check if "${color}" is available…`]);
        // Stage 2: confirmed availability
        const t1 = setTimeout(() =>  {   
          setMessages((m) => [...m, `✅ Confirmed "${color}" is available.`]);
        }, 2000);
        // Stage 3: ask for final confirmation
        const t2 = setTimeout(() => {
          setMessages((msg) => [
            ...msg,
            `Do you want to change the background color to "${color}"?`,
          ]);
          setCanConfirm(true);
        }, 3000);
    
        return () => {
          clearTimeout(t1);
          clearTimeout(t2);
        };
      }, [color]);
    
      return (
        <div className="flex flex-col gap-3">
          {messages.map((msg, i) => (
            <p key={i}>{msg}</p>
          ))}
    
          {canConfirm && (
            <div className="flex gap-2">
              <button
                className="px-4 py-2 bg-green-500 text-white rounded"
                onClick={() => {
                  setBackgroundColor(color!); // Add non-null assertion since we know color is required
                  respond?.(`✅ Background changed to ${color}`);
                  return;
                }}
              >
                Confirm
              </button>
              <button
                className="px-4 py-2 bg-gray-300 text-black rounded"
                onClick={() => respond?.("❌ Cancelled")}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      );
    },
//    handler: async ({ color }) => {
      // This is called AFTER confirmation
      //setBackgroundColor(color);
      //return `Background changed to ${color}`;
  //  },
  });

  return null;
}
