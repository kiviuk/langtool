# Project Architecture

```mermaid
graph TD
    %% Styling
    classDef state fill:#e1f5fe,stroke:#01579b,color:black;
    classDef logic fill:#fff9c4,stroke:#fbc02d,color:black;
    classDef ui fill:#f3e5f5,stroke:#8e24aa,color:black;
    classDef ext fill:#eeeeee,stroke:#9e9e9e,color:black,stroke-dasharray: 5 5;

    subgraph Browser_Context [Browser Environment]
        
        subgraph Background_Service_Worker [Background Script]
            BG[background.js]:::ext
        end

        subgraph Content_Script_Context [Global Namespace: window.AI_WRITING_ASSISTANT]
            direction TB
            
            %% Foundation Layer
            State[state.js]:::state
            Utils[utils.js]:::state
            Error[error-handler.js]:::state

            %% Logic Layer
            Input[input-detection.js]:::logic
            Replace[replacement.js]:::logic
            ReqQueue[request-queue.js]:::logic

            %% UI Layer
            Notif[ui-notifications.js]:::ui
            Dash[ui-dashboard.js]:::ui

            %% Entry Point
            Main[main.js]:::logic
        end
    end

    %% External
    OpenRouter((OpenRouter API)):::ext

    %% Connections - Foundation
    State --> Utils
    State --> Error
    Utils & State --> Notif
    Utils & State --> Replace

    %% Connections - Logic
    Input --> ReqQueue
    ReqQueue --> BG
    BG <==> OpenRouter

    %% Connections - UI & Logic Integration
    Main --> Input
    Main --> Dash
    
    %% The Circular Dependency
    Dash -- "Triggers Refresh" --> ReqQueue
    ReqQueue -- "Updates View" --> Dash
    
    %% Implicit Dependencies via Error Handler
    Error -.-> ReqQueue
    Error -.-> Replace

    click State "Foundation: Constants and Reactive State"
    click Dash "UI: Draggable, Shadow DOM ready"
    click ReqQueue "Logic: Handles API debouncing"
```
