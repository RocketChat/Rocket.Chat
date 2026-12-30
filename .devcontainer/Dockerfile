FROM mcr.microsoft.com/vscode/devcontainers/base:ubuntu-24.04

COPY package.json /tmp/package.json

RUN apt-get update && apt-get install -y \
    apt-transport-https \
    build-essential \
    ca-certificates \
    curl \
    jq \
    libssl-dev && \
    rm -rf /var/lib/apt/lists/*

ENV NVM_DIR=/usr/local/nvm

RUN set -ex && \
    mkdir -p "$NVM_DIR" && \
    curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.3/install.sh \
        -o /tmp/install-nvm.sh && \
    bash /tmp/install-nvm.sh && \
    . "$NVM_DIR/nvm.sh" && \
    NODE_VERSION=$(jq -r '.engines.node | capture(">=?(?<version>[0-9]+\\.[0-9]+\\.[0-9]+)").version' /tmp/package.json) && \
    YARN_VERSION=$(jq -r '.engines.yarn' /tmp/package.json) && \
    nvm install "$NODE_VERSION" && \
    nvm alias default "$NODE_VERSION" && \
    npm install -g corepack && \
    corepack enable && \
    corepack prepare "yarn@$YARN_VERSION" --activate && \
    node --version && \
    yarn --version

# Load NVM whenever Bash starts
RUN echo "export NVM_DIR=$NVM_DIR" >> /etc/bash.bashrc && \
    echo '[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"' >> /etc/bash.bashrc

# Install Meteor
ENV METEOR_INSTALL="/usr/local/meteor"
ENV PATH="$METEOR_INSTALL/bin:$PATH"

RUN curl -fsSL https://install.meteor.com/ | sh && \
    mv ~/.meteor "$METEOR_INSTALL"

RUN echo 'export METEOR_INSTALL="/usr/local/meteor"' >> /etc/bash.bashrc && \
    echo 'export PATH="$METEOR_INSTALL/bin:$PATH"' >> /etc/bash.bashrc && \
    rm -f /tmp/install-nvm.sh /tmp/package.json

CMD ["bash"]
