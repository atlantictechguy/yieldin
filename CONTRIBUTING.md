# 🤝 Contributing to Yeildin Protocol

Thank you for your interest in contributing to Yeildin! This document provides guidelines and instructions for contributing.

---

## 📋 Table of Contents

1. [Code of Conduct](#code-of-conduct)
2. [Getting Started](#getting-started)
3. [Development Workflow](#development-workflow)
4. [Coding Standards](#coding-standards)
5. [Testing Guidelines](#testing-guidelines)
6. [Documentation](#documentation)
7. [Pull Request Process](#pull-request-process)
8. [Security](#security)

---

## Code of Conduct

### Our Pledge

We are committed to providing a welcoming and inclusive environment for all contributors.

**We expect all participants to**:
- ✅ Be respectful and considerate
- ✅ Welcome newcomers and help them learn
- ✅ Accept constructive criticism gracefully
- ✅ Focus on what's best for the community
- ⚠️ Avoid harassment, discrimination, or inappropriate behavior

---

## Getting Started

### Prerequisites

Ensure you have the following installed:
- **Rust** (v1.91.1 or later)
- **Solana CLI** (v3.1.2 or later)
- **Anchor Framework** (v0.31.1 or later)
- **Node.js** (v18 or later)
- **Yarn** package manager

See the [Development Guide](./docs/development/DEVELOPMENT.md) for detailed setup instructions.

### Fork and Clone

```bash
# Fork the repository on GitHub, then:
git clone https://github.com/YOUR_USERNAME/yeildin.git
cd yeildin

# Add upstream remote
git remote add upstream https://github.com/atlantictechguy/yeildin.git

# Install dependencies
yarn install
```

### Build and Test

```bash
# Build the program
anchor build

# Run tests
anchor test

# Run specific test file
yarn run ts-mocha -p ./tsconfig.json tests/deposit.test.ts
```

---

## Development Workflow

### 1. Create a Branch

```bash
# Update your fork
git checkout main
git pull upstream main

# Create feature branch
git checkout -b feature/your-feature-name
```

**Branch Naming Conventions**:
- `feature/` - New features
- `fix/` - Bug fixes
- `docs/` - Documentation updates
- `refactor/` - Code refactoring
- `test/` - Test additions/improvements

### 2. Make Changes

- Write clean, readable code
- Follow existing code style
- Add tests for new functionality
- Update documentation as needed

### 3. Commit Changes

```bash
# Stage changes
git add .

# Commit with descriptive message
git commit -m "feat: add dynamic fee decay mechanism"
```

**Commit Message Format**:
```
<type>: <short description>

<optional detailed description>

<optional footer>
```

**Types**:
- `feat` - New feature
- `fix` - Bug fix
- `docs` - Documentation changes
- `style` - Code style (formatting, no logic change)
- `refactor` - Code refactoring
- `test` - Adding/updating tests
- `chore` - Maintenance tasks

### 4. Push and Create PR

```bash
# Push to your fork
git push origin feature/your-feature-name

# Open a pull request on GitHub
```

---

## Coding Standards

### Rust Code Style

**Follow Rust conventions**:
```rust
// ✅ Good: Clear naming, proper formatting
pub fn calculate_redemption_rate(
    internal_supply: u64,
    total_supply: u64,
) -> Result<u64> {
    if total_supply == 0 {
        return Err(ErrorCode::ZeroTotalSupply.into());
    }
    
    Ok(internal_supply
        .checked_div(total_supply)
        .ok_or(ErrorCode::MathOverflow)?)
}

// ❌ Bad: Poor naming, no error handling
pub fn calc(a: u64, b: u64) -> u64 {
    a / b
}
```

**Best Practices**:
- ✅ Use descriptive variable names
- ✅ Add comments for complex logic
- ✅ Handle all error cases
- ✅ Use checked math operations
- ✅ Follow Anchor patterns
- ⚠️ Avoid unsafe code unless absolutely necessary

### TypeScript Code Style

**Use clear, modern TypeScript**:
```typescript
// ✅ Good: Typed, clear, async/await
async function depositTokens(
  connection: Connection,
  amount: BN,
  tokenMint: PublicKey
): Promise<string> {
  const signature = await program.methods
    .deposit(amount, minLpTokens)
    .accounts({ /* ... */ })
    .rpc();
  
  return signature;
}

// ❌ Bad: Untyped, unclear, promises
function deposit(conn, amt, mint) {
  return program.methods.deposit(amt).accounts({}).rpc().then(sig => sig);
}
```

**Best Practices**:
- ✅ Use TypeScript types
- ✅ Prefer async/await over promises
- ✅ Use descriptive names
- ✅ Add JSDoc comments for public APIs
- ✅ Follow existing code patterns

---

## Testing Guidelines

### Test Requirements

**All contributions must include tests**:
- ✅ Unit tests for new functions
- ✅ Integration tests for features
- ✅ Edge case coverage
- ✅ Error condition testing

### Writing Good Tests

```typescript
// ✅ Good: Clear, descriptive, comprehensive
describe("Deposit Functionality", () => {
  it("should mint LP tokens proportional to deposit amount", async () => {
    const depositAmount = new BN(1_000_000);
    const lpBalanceBefore = await getLpBalance(user);
    
    await program.methods
      .deposit(depositAmount, minLpTokens)
      .accounts({ /* ... */ })
      .rpc();
    
    const lpBalanceAfter = await getLpBalance(user);
    const lpReceived = lpBalanceAfter.sub(lpBalanceBefore);
    
    expect(lpReceived.gte(minLpTokens)).to.be.true;
  });
  
  it("should fail if deposit amount is zero", async () => {
    await expect(
      program.methods.deposit(new BN(0), new BN(0))
        .accounts({ /* ... */ })
        .rpc()
    ).to.be.rejected;
  });
});
```

### Running Tests

```bash
# All tests
anchor test

# Specific test file
yarn run ts-mocha -p ./tsconfig.json tests/deposit.test.ts

# With verbose output
RUST_LOG=debug anchor test
```

---

## Documentation

### Update Documentation

When making changes, update relevant documentation:

- **Code Comments**: Explain complex logic
- **README.md**: For user-facing changes
- **Technical Docs**: For architecture changes
- **API Documentation**: For new public functions

### Documentation Style

```rust
/// Calculates the redemption rate for LP tokens.
///
/// The redemption rate determines how many underlying tokens
/// an LP token can be redeemed for. It increases over time
/// as fees are collected.
///
/// # Arguments
/// * `internal_supply` - The virtual internal LP supply
/// * `total_supply` - The total circulating LP token supply
///
/// # Returns
/// The redemption rate as a fixed-point number
///
/// # Errors
/// Returns `ZeroTotalSupply` if total_supply is zero
pub fn calculate_redemption_rate(
    internal_supply: u64,
    total_supply: u64,
) -> Result<u64> {
    // Implementation...
}
```

---

## Pull Request Process

### Before Submitting

**Checklist**:
- [ ] Code follows style guidelines
- [ ] All tests pass (`anchor test`)
- [ ] New tests added for new functionality
- [ ] Documentation updated
- [ ] No sensitive information in code
- [ ] Commit messages are clear
- [ ] Branch is up to date with main

### PR Description Template

```markdown
## Description
Brief description of what this PR does.

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
Describe how you tested these changes.

## Checklist
- [ ] Tests pass
- [ ] Documentation updated
- [ ] No security issues
- [ ] Follows code style

## Related Issues
Closes #123
```

### Review Process

1. **Automated Checks**: CI/CD runs tests and linters
2. **Code Review**: Maintainers review code quality and design
3. **Testing**: Reviewers may test changes locally
4. **Approval**: At least one maintainer approval required
5. **Merge**: Maintainer merges after approval

### Addressing Feedback

```bash
# Make requested changes
git add .
git commit -m "fix: address review feedback"

# Update PR
git push origin feature/your-feature-name
```

---

## Security

### Security Checklist

Before submitting, verify:

- [ ] No private keys or API keys in code
- [ ] Environment variables used for secrets
- [ ] Input validation on all functions
- [ ] Error handling for edge cases
- [ ] No compiler warnings
- [ ] `.gitignore` prevents sensitive files

See [SECURITY.md](./SECURITY.md) for detailed security guidelines.

---

## Types of Contributions

### We Welcome

✅ **Bug Fixes**: Fix issues in existing code  
✅ **Features**: New functionality (discuss first in issues)  
✅ **Documentation**: Improve or fix documentation  
✅ **Tests**: Add missing test coverage  
✅ **Refactoring**: Improve code quality  
✅ **Performance**: Optimize existing code  

### Start Here (Good First Issues)

Looking for something to work on? Check issues labeled:
- `good first issue` - Beginner-friendly
- `help wanted` - Community input needed
- `documentation` - Improve docs

---

## Communication

### Where to Ask Questions

- **General Questions**: Open a GitHub Discussion
- **Bug Reports**: Open a GitHub Issue
- **Feature Requests**: Open a GitHub Issue with proposal
- **Security Issues**: Email https://x.com/STACCoverflow (do not open public issue)

### Response Time

- Issues: Within 48 hours
- Pull Requests: Within 3-5 days
- Security Reports: Within 24 hours

---

## Recognition

### Contributors

All contributors are recognized in:
- GitHub contributors page
- Release notes (for significant contributions)
- Annual contributor report

### Becoming a Maintainer

Regular contributors may be invited to become maintainers. Criteria:
- Multiple quality contributions
- Good understanding of codebase
- Active participation in reviews
- Demonstrated commitment to project

---

## License

By contributing to Yeildin Protocol, you agree that your contributions will be licensed under the Apache License 2.0.

---

## Thank You! 🙏

Every contribution, no matter how small, makes Yeildin better. We appreciate your time and effort!

**Questions?** Open a discussion or reach out to the maintainers.

---

*Last Updated: December 6, 2025*
